import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import Job from "../models/Job.js";
import Payment from "../models/Payment.js";
import Proposal from "../models/Proposal.js";
import User from "../models/User.js";
import { asyncHandler, HttpError } from "../utils/http.js";

const NOVAC_API_URL =
  process.env.NOVAC_API_URL ?? "https://api.novacpayment.com";
const NOVAC_WEBHOOK_IPS = (process.env.NOVAC_WEBHOOK_IPS ?? "18.233.137.110")
  .split(",")
  .map((ip) => ip.trim())
  .filter(Boolean);

async function novacRequest(path, options = {}, keyType = "secret") {
  const apiKey =
    keyType === "public"
      ? process.env.NOVAC_PUBLIC_KEY
      : (process.env.NOVAC_SECRET_KEY ?? process.env.NOVAC_API_KEY);
  if (!apiKey) {
    throw new HttpError(
      503,
      keyType === "public"
        ? "Novac public key (NOVAC_PUBLIC_KEY) is not configured."
        : "Novac secret key (NOVAC_SECRET_KEY) is not configured.",
    );
  }

  const response = await fetch(`${NOVAC_API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.status !== true || !payload.data) {
    const message =
      payload?.message ?? "Novac could not process the payment request.";
    throw new HttpError(502, message);
  }
  return payload.data;
}

function sameAmount(left, right) {
  return Number(left).toFixed(2) === Number(right).toFixed(2);
}

async function verifyAndSavePayment(payment) {
  const data = await novacRequest(
    `/api/v1/checkout/${encodeURIComponent(payment.reference)}/verify`,
    {},
    "secret",
  );

  if (data.transactionReference !== payment.reference) {
    throw new HttpError(502, "Novac transaction reference did not match.");
  }
  if (
    !sameAmount(data.amount, payment.amount) ||
    data.currency !== payment.currency
  ) {
    throw new HttpError(
      409,
      "Verified payment amount or currency does not match the job.",
    );
  }
  if (
    process.env.NOVAC_EXPECTED_DOMAIN &&
    data.domain !== process.env.NOVAC_EXPECTED_DOMAIN
  ) {
    throw new HttpError(
      409,
      "Payment environment does not match the configured Novac environment.",
    );
  }

  let status = data.status;
  const validStatuses = new Set([
    "pending",
    "verification_pending",
    "successful",
    "failed",
    "abandoned",
    "reversed",
  ]);
  if (!validStatuses.has(status)) {
    throw new HttpError(
      502,
      "Novac returned an unsupported transaction status.",
    );
  }

  if (status === "successful") {
    const anotherSuccessfulAttempt = await Payment.exists({
      proposal: payment.proposal,
      status: "successful",
      _id: { $ne: payment._id },
    });
    if (anotherSuccessfulAttempt) status = "duplicate";
  }

  const updatedPayment = await Payment.findByIdAndUpdate(
    payment._id,
    {
      $set: {
        status,
        chargedAmount: Number.isFinite(Number(data.chargedAmount))
          ? Number(data.chargedAmount)
          : payment.amount,
        domain: data.domain ?? "",
        channel: data.channel ?? "",
        gatewayMessage: data.gatewayResponseMessage ?? data.statusMessage ?? "",
        verifiedAt: new Date(),
        ...(status === "successful"
          ? { paidAt: data.paidAt ? new Date(data.paidAt) : new Date() }
          : {}),
      },
    },
    { new: true, runValidators: true },
  );

  if (status === "successful") {
    await Job.findOneAndUpdate(
      { _id: payment.job, status: "open" },
      { $set: { status: "in-progress" } },
    );
  }

  return updatedPayment;
}

export const createJobPaymentCheckout = asyncHandler(async (req, res) => {
  const job = await Job.findOne({
    _id: req.params.jobId,
    buyer: req.user.user_id,
  });
  if (!job) throw new HttpError(404, "Job not found.");
  if (
    !["open", "in-progress"].includes(job.status) ||
    String(job.assignedProposal) !== req.params.proposalId
  ) {
    throw new HttpError(409, "Hire a proposal before starting payment.");
  }

  const proposal = await Proposal.findOne({
    _id: req.params.proposalId,
    job: job._id,
    status: "accepted",
  }).populate("seller", "fullName email");
  if (!proposal) throw new HttpError(404, "Accepted proposal not found.");

  const successfulPayment = await Payment.findOne({
    proposal: proposal._id,
    status: "successful",
  });
  if (successfulPayment)
    throw new HttpError(409, "This proposal has already been paid.");

  const existingPending = await Payment.findOne({
    proposal: proposal._id,
    status: "pending",
    checkoutUrl: { $ne: "" },
  }).sort({ createdAt: -1 });
  if (existingPending) {
    res.json({
      payment: existingPending,
      paymentRedirectUrl: existingPending.checkoutUrl,
    });
    return;
  }

  const buyer = await User.findById(req.user.user_id).select("fullName email");
  if (!buyer) throw new HttpError(404, "Buyer profile not found.");

  const reference = `GDX${Date.now()}${randomBytes(8).toString("hex")}`;
  const payment = await Payment.create({
    reference,
    buyer: buyer._id,
    seller: proposal.seller._id,
    job: job._id,
    proposal: proposal._id,
    amount: proposal.amount,
    currency: "NGN",
    status: "pending",
  });

  try {
    const frontendUrl = (
      process.env.FRONTEND_URL ?? "http://localhost:5173"
    ).replace(/\/$/, "");
    const fullName = buyer.fullName.trim().split(/\s+/);
    const novacData = await novacRequest(
      "/api/v1/initiate",
      {
        method: "POST",
        body: JSON.stringify({
          transactionReference: reference,
          amount: proposal.amount,
          currency: "NGN",
          metaData: JSON.stringify({
            gigdexPaymentId: String(payment._id),
            jobId: String(job._id),
            proposalId: String(proposal._id),
          }),
          redirectUrl: `${frontendUrl}/payment/success?reference=${encodeURIComponent(reference)}`,
          allowedPaymentOptions:
            process.env.NOVAC_PAYMENT_OPTIONS ?? "CARD,PWBT,USSD,OPAY,PALMPAY",
          checkoutCustomerData: {
            email: buyer.email,
            firstName: fullName[0] ?? "GigDex",
            lastName: fullName.slice(1).join(" ") || "Buyer",
            phoneNumber: "",
          },
          checkoutCustomizationData: {
            logoUrl: "",
            paymentDescription: `GigDex job: ${job.title}`,
            checkoutModalTitle: "Complete GigDex payment",
          },
        }),
      },
      "public",
    );

    if (!novacData.paymentRedirectUrl) {
      throw new HttpError(502, "Novac did not return a checkout URL.");
    }

    const updatedPayment = await Payment.findByIdAndUpdate(
      payment._id,
      { $set: { checkoutUrl: novacData.paymentRedirectUrl } },
      { new: true },
    );
    res.status(201).json({
      payment: updatedPayment,
      paymentRedirectUrl: novacData.paymentRedirectUrl,
    });
  } catch (error) {
    await Payment.findByIdAndUpdate(payment._id, {
      $set: {
        status: "failed",
        gatewayMessage: error.message ?? "Checkout initialization failed.",
      },
    });
    throw error;
  }
});

export const verifyJobPayment = asyncHandler(async (req, res) => {
  const reference = String(req.params.reference ?? "").split("?")[0].trim();
  const payment = await Payment.findOne({
    reference,
    buyer: req.user.user_id,
  });
  if (!payment) throw new HttpError(404, "Payment not found.");

  const verifiedPayment = await verifyAndSavePayment(payment);
  const populated = await Payment.findById(verifiedPayment._id)
    .populate("job", "title category budget status")
    .populate("seller", "fullName department");
  res.json({ payment: populated ?? verifiedPayment });
});

export const novacWebhook = asyncHandler(async (req, res) => {
  const clientIp = (req.ip ?? "").replace(/^::ffff:/, "");
  if (!NOVAC_WEBHOOK_IPS.includes(clientIp)) {
    res.status(403).json({ error: "Webhook source is not allowed." });
    return;
  }

  const event = req.body;
  if (event?.notify !== "transaction") {
    res.status(200).json({ received: true, ignored: true });
    return;
  }

  const reference = event.data?.transactionReference ?? event.data?.reference;
  if (!reference) {
    res.status(200).json({ received: true, ignored: true });
    return;
  }

  const payment = await Payment.findOne({ reference });
  if (!payment) {
    res.status(200).json({ received: true, ignored: true });
    return;
  }

  await verifyAndSavePayment(payment);
  res.status(200).json({ received: true });
});

export const getPaymentSummary = asyncHandler(async (req, res) => {
  const userId = new mongoose.Types.ObjectId(String(req.user.user_id));
  const [spent, pending, received] = await Promise.all([
    Payment.aggregate([
      {
        $match: {
          buyer: userId,
          status: "successful",
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: { $ifNull: ["$chargedAmount", "$amount"] } },
        },
      },
    ]),
    Payment.aggregate([
      {
        $match: {
          seller: userId,
          status: "successful",
          releasedAt: null,
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    Payment.aggregate([
      {
        $match: {
          seller: userId,
          status: "successful",
          releasedAt: { $ne: null },
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);

  res.json({
    totalSpent: spent[0]?.total ?? 0,
    pendingPayment: pending[0]?.total ?? 0,
    totalReceived: received[0]?.total ?? 0,
    currency: "NGN",
  });
});

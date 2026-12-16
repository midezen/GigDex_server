import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import Job from "../models/Job.js";
import Payment from "../models/Payment.js";
import Proposal from "../models/Proposal.js";
import User from "../models/User.js";
import {
  asyncHandler,
  HttpError,
  requirePositiveNumber,
  requireText,
} from "../utils/http.js";

const buyerFields = "fullName department avatar";
const sellerFields = "fullName department avatar isAvailable sellerProfile";

export const listJobs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 20),
  );
  const filter = { status: "open", assignedProposal: null };
  if (typeof req.query.category === "string" && req.query.category.trim()) {
    filter.category = req.query.category.trim();
  }

  const [jobs, total] = await Promise.all([
    Job.find(filter)
      .populate("buyer", buyerFields)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Job.countDocuments(filter),
  ]);

  res.json({ jobs, page, limit, total, pages: Math.ceil(total / limit) });
});

export const getJob = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.jobId))
    throw new HttpError(400, "Invalid job ID.");
  const job = await Job.findById(req.params.jobId).populate(
    "buyer",
    buyerFields,
  );
  if (!job) throw new HttpError(404, "Job not found.");

  const viewerId = req.user?.user_id ?? req.user?._id;
  const isOwner = viewerId && String(job.buyer._id) === String(viewerId);
  const proposals = isOwner
    ? await Proposal.find({ job: job._id })
        .populate("seller", sellerFields)
        .sort({ createdAt: -1 })
        .lean()
    : undefined;
  const payments = isOwner
    ? await Payment.find({ job: job._id }).sort({ createdAt: -1 }).lean()
    : [];
  const paymentByProposal = new Map();
  for (const payment of payments) {
    const key = String(payment.proposal);
    if (!paymentByProposal.has(key) || payment.status === "successful") {
      paymentByProposal.set(key, payment);
    }
  }
  const enrichedProposals = proposals?.map((proposal) => {
    const payment = paymentByProposal.get(String(proposal._id));
    return {
      ...proposal,
      payment: payment
        ? {
            reference: payment.reference,
            status: payment.status,
            amount: payment.amount,
            paidAt: payment.paidAt,
          }
        : null,
    };
  });
  res.json({ job, ...(enrichedProposals ? { proposals: enrichedProposals } : {}) });
});

export const createJob = asyncHandler(async (req, res) => {
  const buyer = await User.findById(req.user.user_id);
  if (!buyer) throw new HttpError(404, "Profile not found.");
  if (buyer.role !== "buyer")
    throw new HttpError(403, "Switch to buyer mode to post a job.");
  const job = await Job.create({
    buyer: buyer._id,
    title: requireText(req.body.title, "Job title", { min: 5, max: 140 }),
    category: requireText(req.body.category, "Job category", { max: 80 }),
    description: requireText(req.body.description, "Job description", {
      min: 25,
      max: 6000,
    }),
    budget: requirePositiveNumber(req.body.budget, "Budget"),
  });
  res.status(201).json({ job });
});

export const createProposal = asyncHandler(async (req, res) => {
  const seller = await User.findById(req.user.user_id);
  if (!seller) throw new HttpError(404, "Profile not found.");
  if (seller.role !== "seller" || seller.sellerProfile?.kind !== "service") {
    throw new HttpError(
      403,
      "Complete service seller setup before sending proposals.",
    );
  }
  if (!mongoose.isValidObjectId(req.params.jobId))
    throw new HttpError(400, "Invalid job ID.");
  const job = await Job.findById(req.params.jobId);
  if (!job || job.status !== "open" || job.assignedProposal)
    throw new HttpError(404, "This job is no longer open.");
  if (job.buyer.equals(seller._id))
    throw new HttpError(403, "You cannot propose on your own job.");

  const amount = requirePositiveNumber(req.body.amount, "Proposal amount");
  const timeline = requireText(req.body.timeline, "Delivery timeline", {
    max: 120,
  });
  const pitch = requireText(req.body.pitch, "Proposal message", {
    min: 20,
    max: 3000,
  });

  let proposal = await Proposal.findOne({ job: job._id, seller: seller._id });
  if (proposal?.status === "accepted")
    throw new HttpError(409, "Your proposal has already been accepted.");
  if (proposal) {
    proposal.amount = amount;
    proposal.timeline = timeline;
    proposal.pitch = pitch;
    proposal.status = "pending";
    await proposal.save();
  } else {
    proposal = await Proposal.create({
      job: job._id,
      seller: seller._id,
      amount,
      timeline,
      pitch,
    });
  }

  const participants = [seller._id, job.buyer];
  let conversation = await Conversation.findOne({
    job: job._id,
    kind: "proposal",
    participants: { $all: participants },
  });
  if (!conversation) {
    conversation = await Conversation.create({
      participants,
      kind: "proposal",
      job: job._id,
      proposal: proposal._id,
      messages: [{ sender: seller._id, body: pitch }],
      lastMessageAt: new Date(),
    });
  } else {
    conversation.proposal = proposal._id;
    conversation.messages.push({ sender: seller._id, body: pitch });
    conversation.lastMessageAt = new Date();
    await conversation.save();
  }

  res.status(201).json({ proposal, conversationId: conversation._id });
});

export const updateProposalStatus = asyncHandler(async (req, res) => {
  if (
    !mongoose.isValidObjectId(req.params.jobId) ||
    !mongoose.isValidObjectId(req.params.proposalId)
  ) {
    throw new HttpError(400, "Invalid job or proposal ID.");
  }
  if (!["accepted", "declined"].includes(req.body.status)) {
    throw new HttpError(400, "Proposal status must be accepted or declined.");
  }

  const job = await Job.findOne({
    _id: req.params.jobId,
    buyer: req.user.user_id,
  });
  if (!job) throw new HttpError(404, "Job not found.");
  const proposal = await Proposal.findOne({
    _id: req.params.proposalId,
    job: job._id,
    status: "pending",
  });
  if (!proposal) throw new HttpError(404, "Pending proposal not found.");

  if (req.body.status === "accepted") {
    const claimedJob = await Job.findOneAndUpdate(
      {
        _id: job._id,
        buyer: req.user.user_id,
        status: "open",
        assignedProposal: null,
      },
      { $set: { assignedProposal: proposal._id } },
      { new: true },
    );
    if (!claimedJob)
      throw new HttpError(
        409,
        "Another proposal has already been accepted for this job.",
      );
    proposal.status = "accepted";
    await proposal.save();
    await Proposal.updateMany(
      { job: job._id, _id: { $ne: proposal._id }, status: "pending" },
      { $set: { status: "declined" } },
    );

    const participants = [req.user.user_id, proposal.seller];
    let conversation = await Conversation.findOne({
      job: job._id,
      kind: "hire",
      participants: { $all: participants },
    });
    const hireMessage = `You've been hired for "${job.title}". Let's align on details here and proceed to Novac payment when ready.`;
    if (!conversation) {
      conversation = await Conversation.create({
        participants,
        kind: "hire",
        job: job._id,
        proposal: proposal._id,
        messages: [{ sender: req.user.user_id, body: hireMessage }],
        lastMessageAt: new Date(),
      });
    } else {
      conversation.proposal = proposal._id;
      conversation.messages.push({ sender: req.user.user_id, body: hireMessage });
      conversation.lastMessageAt = new Date();
      await conversation.save();
    }

    res.json({
      proposal,
      job: claimedJob,
      conversationId: conversation._id,
    });
    return;
  }

  proposal.status = "declined";
  await proposal.save();
  res.json({ proposal });
});

export const listMyJobs = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ buyer: req.user.user_id })
    .sort({ createdAt: -1 })
    .lean();
  const jobIds = jobs.map((job) => job._id);
  const [proposals, payments] = jobIds.length
    ? await Promise.all([
        Proposal.find({ job: { $in: jobIds } })
          .populate("seller", sellerFields)
          .sort({ createdAt: -1 })
          .lean(),
        Payment.find({ job: { $in: jobIds } })
          .sort({ createdAt: -1 })
          .lean(),
      ])
    : [[], []];

  const paymentByProposal = new Map();
  for (const payment of payments) {
    const key = String(payment.proposal);
    if (!paymentByProposal.has(key) || payment.status === "successful") {
      paymentByProposal.set(key, payment);
    }
  }

  const enrichedProposals = proposals.map((proposal) => {
    const payment = paymentByProposal.get(String(proposal._id));
    return {
      ...proposal,
      payment: payment
        ? {
            reference: payment.reference,
            status: payment.status,
            amount: payment.amount,
            paidAt: payment.paidAt,
          }
        : null,
    };
  });

  res.json({ jobs, proposals: enrichedProposals });
});

export const listMyProposals = asyncHandler(async (req, res) => {
  const proposals = await Proposal.find({ seller: req.user.user_id })
    .populate(
      "job",
      "title category budget status buyer assignedProposal buyerMarkedDone sellerMarkedDone",
    )
    .sort({ updatedAt: -1 });
  res.json({ proposals });
});

export const markJobDone = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.jobId)) {
    throw new HttpError(400, "Invalid job ID.");
  }
  const userId = String(req.user.user_id ?? req.user._id);
  const job = await Job.findById(req.params.jobId);
  if (!job) throw new HttpError(404, "Job not found.");
  if (job.status !== "in-progress") {
    throw new HttpError(
      409,
      "Only paid, in-progress jobs can be marked as done.",
    );
  }
  if (!job.assignedProposal) {
    throw new HttpError(409, "No hired proposal is assigned to this job.");
  }

  const proposal = await Proposal.findById(job.assignedProposal).select(
    "seller",
  );
  if (!proposal) throw new HttpError(404, "Assigned proposal not found.");

  const isBuyer = String(job.buyer) === userId;
  const isSeller = String(proposal.seller) === userId;
  if (!isBuyer && !isSeller) {
    throw new HttpError(403, "You are not a participant on this job.");
  }

  if (isBuyer) job.buyerMarkedDone = true;
  if (isSeller) job.sellerMarkedDone = true;

  const bothDone = Boolean(job.buyerMarkedDone && job.sellerMarkedDone);
  if (bothDone) {
    job.status = "complete";
    job.completedAt = new Date();
  }
  await job.save();

  if (bothDone) {
    await Payment.updateMany(
      { job: job._id, status: "successful", releasedAt: null },
      { $set: { releasedAt: new Date() } },
    );
  }

  res.json({ job, released: bothDone });
});

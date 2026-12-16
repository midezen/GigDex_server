import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import Job from "../models/Job.js";
import Proposal from "../models/Proposal.js";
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
  const filter = { status: "open" };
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

  const isOwner = req.user?.id && job.buyer._id.equals(req.user._id);
  const proposals = isOwner
    ? await Proposal.find({ job: job._id })
        .populate("seller", sellerFields)
        .sort({ createdAt: -1 })
    : undefined;
  res.json({ job, ...(proposals ? { proposals } : {}) });
});

export const createJob = asyncHandler(async (req, res) => {
  console.log(req.user);
  if (req.user.role !== "buyer")
    throw new HttpError(403, "Switch to buyer mode to post a job.");
  const job = await Job.create({
    buyer: req.user._id,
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
  if (
    req.user.role !== "seller" ||
    req.user.sellerProfile?.kind !== "service"
  ) {
    throw new HttpError(
      403,
      "Complete service seller setup before sending proposals.",
    );
  }
  if (!mongoose.isValidObjectId(req.params.jobId))
    throw new HttpError(400, "Invalid job ID.");
  const job = await Job.findById(req.params.jobId);
  if (!job || job.status !== "open")
    throw new HttpError(404, "This job is no longer open.");
  if (job.buyer.equals(req.user._id))
    throw new HttpError(403, "You cannot propose on your own job.");

  const amount = requirePositiveNumber(req.body.amount, "Proposal amount");
  const timeline = requireText(req.body.timeline, "Delivery timeline", {
    max: 120,
  });
  const pitch = requireText(req.body.pitch, "Proposal message", {
    min: 20,
    max: 3000,
  });

  let proposal = await Proposal.findOne({ job: job._id, seller: req.user._id });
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
      seller: req.user._id,
      amount,
      timeline,
      pitch,
    });
  }

  const participants = [req.user._id, job.buyer];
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
      messages: [{ sender: req.user._id, body: pitch }],
      lastMessageAt: new Date(),
    });
  } else {
    conversation.proposal = proposal._id;
    conversation.messages.push({ sender: req.user._id, body: pitch });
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

  const job = await Job.findOne({ _id: req.params.jobId, buyer: req.user._id });
  if (!job) throw new HttpError(404, "Job not found.");
  const proposal = await Proposal.findOne({
    _id: req.params.proposalId,
    job: job._id,
    status: "pending",
  });
  if (!proposal) throw new HttpError(404, "Pending proposal not found.");

  if (req.body.status === "accepted") {
    const claimedJob = await Job.findOneAndUpdate(
      { _id: job._id, buyer: req.user._id, status: "open" },
      { $set: { status: "in-progress", assignedProposal: proposal._id } },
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
    res.json({ proposal, job: claimedJob });
    return;
  }

  proposal.status = "declined";
  await proposal.save();
  res.json({ proposal });
});

export const listMyJobs = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ buyer: req.user._id }).sort({ createdAt: -1 });
  res.json({ jobs });
});

export const listMyProposals = asyncHandler(async (req, res) => {
  const proposals = await Proposal.find({ seller: req.user._id })
    .populate("job", "title category budget status buyer")
    .sort({ updatedAt: -1 });
  res.json({ proposals });
});

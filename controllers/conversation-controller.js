import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import Payment from "../models/Payment.js";
import Service from "../models/Service.js";
import { asyncHandler, HttpError, requireText } from "../utils/http.js";

const participantFields = "fullName department avatar role isAvailable";
const conversationPopulate = [
  { path: "participants", select: participantFields },
  { path: "messages.sender", select: "fullName avatar" },
  { path: "service", select: "title category price owner" },
  {
    path: "job",
    select:
      "title category budget status buyer assignedProposal buyerMarkedDone sellerMarkedDone",
  },
  { path: "proposal", select: "amount timeline pitch status seller" },
];

async function attachPayments(conversations) {
  const proposalIds = conversations
    .map((conv) => conv.proposal?._id)
    .filter(Boolean);
  if (!proposalIds.length) return conversations;

  const payments = await Payment.find({ proposal: { $in: proposalIds } })
    .sort({ createdAt: -1 })
    .lean();
  const paymentByProposal = new Map();
  for (const payment of payments) {
    const key = String(payment.proposal);
    if (!paymentByProposal.has(key) || payment.status === "successful") {
      paymentByProposal.set(key, payment);
    }
  }

  return conversations.map((conv) => {
    const plain = typeof conv.toObject === "function" ? conv.toObject() : conv;
    const proposalId = plain.proposal?._id ? String(plain.proposal._id) : null;
    const payment = proposalId ? paymentByProposal.get(proposalId) : null;
    return {
      ...plain,
      payment: payment
        ? {
            reference: payment.reference,
            status: payment.status,
            amount: payment.amount,
            paidAt: payment.paidAt,
            releasedAt: payment.releasedAt,
          }
        : null,
    };
  });
}

export const listConversations = asyncHandler(async (req, res) => {
  const filter = { participants: req.user._id };
  if (req.query.kind !== undefined) {
    if (!["message", "hire", "proposal"].includes(req.query.kind)) {
      throw new HttpError(
        400,
        "Conversation kind must be message, hire, or proposal.",
      );
    }
    filter.kind = req.query.kind;
  }

  const conversations = await Conversation.find(filter)
    .populate(conversationPopulate)
    .sort({ lastMessageAt: -1 });
  res.json({ conversations: await attachPayments(conversations) });
});

export const startServiceConversation = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId))
    throw new HttpError(400, "Invalid service ID.");
  const kind = req.body.kind;
  if (kind !== "message" && kind !== "hire") {
    throw new HttpError(400, "Conversation kind must be message or hire.");
  }
  const body = requireText(req.body.message, "Message", { min: 8, max: 5000 });
  const service = await Service.findOne({
    _id: req.params.serviceId,
    status: "active",
  });
  if (!service) throw new HttpError(404, "Service not found.");
  if (service.owner.equals(req.user._id))
    throw new HttpError(400, "You cannot contact yourself.");

  const participants = [req.user._id, service.owner];
  let conversation = await Conversation.findOne({
    service: service._id,
    kind,
    participants: { $all: participants },
  });

  if (!conversation) {
    conversation = await Conversation.create({
      participants,
      kind,
      service: service._id,
      messages: [{ sender: req.user._id, body }],
      lastMessageAt: new Date(),
    });
  } else {
    conversation.messages.push({ sender: req.user._id, body });
    conversation.lastMessageAt = new Date();
    await conversation.save();
  }

  await conversation.populate(conversationPopulate);
  res.status(201).json({ conversation });
});

export const getConversation = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.conversationId)) {
    throw new HttpError(400, "Invalid conversation ID.");
  }
  const conversation = await Conversation.findOne({
    _id: req.params.conversationId,
    participants: req.user._id,
  }).populate(conversationPopulate);
  if (!conversation) throw new HttpError(404, "Conversation not found.");
  const [enriched] = await attachPayments([conversation]);
  res.json({ conversation: enriched });
});

export const sendMessage = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.conversationId)) {
    throw new HttpError(400, "Invalid conversation ID.");
  }
  const body = requireText(req.body.message, "Message", { max: 5000 });
  const conversation = await Conversation.findOne({
    _id: req.params.conversationId,
    participants: req.user._id,
  });
  if (!conversation) throw new HttpError(404, "Conversation not found.");

  conversation.messages.push({ sender: req.user._id, body });
  conversation.lastMessageAt = new Date();
  await conversation.save();
  await conversation.populate(conversationPopulate);
  res.status(201).json({ conversation });
});

import mongoose from "mongoose";

const MessageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 5000,
    },
  },
  { timestamps: true },
);

const ConversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [
        { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      ],
      validate: [
        (ids) => ids.length === 2,
        "A conversation must have two participants",
      ],
      index: true,
    },
    kind: {
      type: String,
      enum: ["message", "hire", "proposal"],
      required: true,
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      default: null,
    },
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", default: null },
    proposal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Proposal",
      default: null,
    },
    messages: { type: [MessageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true, versionKey: false },
);

ConversationSchema.index(
  { job: 1, kind: 1, "participants.0": 1, "participants.1": 1 },
  {
    unique: true,
    partialFilterExpression: { kind: "proposal", job: { $type: "objectId" } },
  },
);

export default mongoose.models.Conversation ??
  mongoose.model("Conversation", ConversationSchema);

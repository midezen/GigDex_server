import mongoose from "mongoose";

const ProposalSchema = new mongoose.Schema(
  {
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      index: true,
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 1 },
    timeline: { type: String, required: true, trim: true, maxlength: 120 },
    pitch: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 3000,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "withdrawn"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

ProposalSchema.index({ job: 1, seller: 1 }, { unique: true });

export default mongoose.models.Proposal ??
  mongoose.model("Proposal", ProposalSchema);

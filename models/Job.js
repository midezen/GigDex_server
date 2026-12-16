import mongoose from "mongoose";

const JobSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 140,
    },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 25,
      maxlength: 6000,
    },
    budget: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ["open", "in-progress", "complete", "cancelled"],
      default: "open",
      index: true,
    },
    assignedProposal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Proposal",
      default: null,
    },
    buyerMarkedDone: {
      type: Boolean,
      default: false,
    },
    sellerMarkedDone: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true, versionKey: false },
);

JobSchema.index({ status: 1, category: 1, createdAt: -1 });

export default mongoose.models.Job ?? mongoose.model("Job", JobSchema);

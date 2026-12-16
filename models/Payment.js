import mongoose from "mongoose";

const PaymentSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      index: true,
    },
    proposal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Proposal",
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, default: "NGN" },
    checkoutUrl: { type: String, default: "" },
    status: {
      type: String,
      enum: [
        "pending",
        "verification_pending",
        "successful",
        "failed",
        "abandoned",
        "reversed",
        "duplicate",
      ],
      default: "pending",
      index: true,
    },
    chargedAmount: { type: Number, default: null },
    domain: { type: String, default: "" },
    channel: { type: String, default: "" },
    gatewayMessage: { type: String, default: "" },
    verifiedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    releasedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

PaymentSchema.index({ buyer: 1, status: 1, createdAt: -1 });
PaymentSchema.index({ seller: 1, status: 1, createdAt: -1 });

export default mongoose.models.Payment ??
  mongoose.model("Payment", PaymentSchema);

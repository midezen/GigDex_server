import mongoose from "mongoose";

const ServiceSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 140,
    },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 30,
      maxlength: 4000,
    },
    price: { type: Number, required: true, min: 0 },
    delivery: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "To be agreed",
    },
    image: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    status: {
      type: String,
      enum: ["active", "paused"],
      default: "active",
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.models.Service ??
  mongoose.model("Service", ServiceSchema);

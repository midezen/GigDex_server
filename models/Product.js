import mongoose from "mongoose";

const ProductSchema = new mongoose.Schema(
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
    price: { type: Number, required: true, min: 0 },
    condition: {
      type: String,
      required: true,
      enum: ["New", "Like New", "Good", "Fair"],
    },
    location: { type: String, required: true, trim: true, maxlength: 180 },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 4000,
    },
    image: {
      url: { type: String, required: true },
      publicId: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ["active", "paused", "sold"],
      default: "active",
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

ProductSchema.index({ status: 1, category: 1, createdAt: -1 });

export default mongoose.models.Product ??
  mongoose.model("Product", ProductSchema);

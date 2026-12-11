import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

const ImageSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

const PortfolioProjectSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 3000,
    },
    tools: { type: [{ type: String, trim: true, maxlength: 40 }], default: [] },
    image: { type: ImageSchema, required: true },
  },
  { timestamps: true },
);

const SellerProfileSchema = new Schema(
  {
    kind: { type: String, enum: ["service", "items"], required: true },
    title: { type: String, trim: true, maxlength: 140 },
    category: { type: String, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 4000 },
    startingPrice: { type: Number, min: 0 },
    portfolioUrl: { type: String, trim: true, maxlength: 2048 },
    shopName: { type: String, trim: true, maxlength: 100 },
    pickupPoint: { type: String, trim: true, maxlength: 180 },
    projects: { type: [PortfolioProjectSchema], default: [] },
  },
  { _id: false },
);

const UserSchema = new Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    department: { type: String, required: true, trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["buyer", "seller"],
      default: "buyer",
      required: true,
    },
    sellerProfile: { type: SellerProfileSchema, default: undefined },
    avatar: { type: ImageSchema, default: undefined },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

export default models.User ?? model("User", UserSchema);

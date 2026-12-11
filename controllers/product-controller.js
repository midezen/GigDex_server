import mongoose from "mongoose";
import Product from "../models/Product.js";
import { deleteImage, uploadImage } from "../config/cloudinary.js";
import {
  asyncHandler,
  HttpError,
  requirePositiveNumber,
  requireText,
} from "../utils/http.js";

const ownerFields = "fullName department avatar isAvailable";
const conditions = ["New", "Like New", "Good", "Fair"];

export const listProducts = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 20),
  );
  const filter = { status: "active" };
  if (typeof req.query.category === "string" && req.query.category.trim()) {
    filter.category = req.query.category.trim();
  }
  if (conditions.includes(req.query.condition))
    filter.condition = req.query.condition;

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate("owner", ownerFields)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Product.countDocuments(filter),
  ]);
  res.json({ products, page, limit, total, pages: Math.ceil(total / limit) });
});

export const getProduct = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.productId))
    throw new HttpError(400, "Invalid product ID.");
  const product = await Product.findOne({
    _id: req.params.productId,
    status: "active",
  }).populate("owner", ownerFields);
  if (!product) throw new HttpError(404, "Product not found.");
  res.json({ product });
});

export const createProduct = asyncHandler(async (req, res) => {
  if (req.user.role !== "seller" || req.user.sellerProfile?.kind !== "items") {
    throw new HttpError(
      403,
      "Complete item seller setup before listing products.",
    );
  }
  if (!req.file) throw new HttpError(400, "A product image is required.");
  if (!conditions.includes(req.body.condition)) {
    throw new HttpError(
      400,
      `Condition must be one of: ${conditions.join(", ")}.`,
    );
  }

  const productDetails = {
    title: requireText(req.body.title, "Product title", { min: 3, max: 140 }),
    category: requireText(req.body.category, "Product category", { max: 80 }),
    price: requirePositiveNumber(req.body.price, "Product price"),
    condition: req.body.condition,
    location: requireText(req.body.location, "Pickup location", { max: 180 }),
    description: requireText(req.body.description, "Product description", {
      min: 20,
      max: 4000,
    }),
  };
  const image = await uploadImage(req.file, `products/${req.user.id}`);
  const product = await Product.create({
    owner: req.user._id,
    ...productDetails,
    image,
  });
  res.status(201).json({ product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.productId))
    throw new HttpError(400, "Invalid product ID.");
  const product = await Product.findById(req.params.productId);
  if (!product) throw new HttpError(404, "Product not found.");
  if (!product.owner.equals(req.user._id))
    throw new HttpError(403, "You can only edit your own product.");

  if (req.body.title !== undefined)
    product.title = requireText(req.body.title, "Product title", {
      min: 3,
      max: 140,
    });
  if (req.body.category !== undefined)
    product.category = requireText(req.body.category, "Product category", {
      max: 80,
    });
  if (req.body.price !== undefined)
    product.price = requirePositiveNumber(req.body.price, "Product price");
  if (req.body.location !== undefined)
    product.location = requireText(req.body.location, "Pickup location", {
      max: 180,
    });
  if (req.body.description !== undefined)
    product.description = requireText(
      req.body.description,
      "Product description",
      { min: 20, max: 4000 },
    );
  if (req.body.condition !== undefined) {
    if (!conditions.includes(req.body.condition))
      throw new HttpError(
        400,
        `Condition must be one of: ${conditions.join(", ")}.`,
      );
    product.condition = req.body.condition;
  }
  if (req.body.status !== undefined) {
    if (!["active", "paused", "sold"].includes(req.body.status))
      throw new HttpError(400, "Invalid product status.");
    product.status = req.body.status;
  }

  const previousImage = req.file ? product.image.publicId : null;
  if (req.file)
    product.image = await uploadImage(req.file, `products/${req.user.id}`);
  await product.save();
  if (previousImage) await deleteImage(previousImage);
  res.json({ product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.productId))
    throw new HttpError(400, "Invalid product ID.");
  const product = await Product.findById(req.params.productId);
  if (!product) throw new HttpError(404, "Product not found.");
  if (!product.owner.equals(req.user._id))
    throw new HttpError(403, "You can only delete your own product.");
  await product.deleteOne();
  await deleteImage(product.image.publicId);
  res.status(204).end();
});

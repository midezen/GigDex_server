import mongoose from "mongoose";
import Service from "../models/Service.js";
import { deleteImage, uploadImage } from "../config/cloudinary.js";
import { backfillMissingServices } from "../utils/sync-service.js";
import {
  asyncHandler,
  HttpError,
  requirePositiveNumber,
  requireText,
} from "../utils/http.js";

const providerFields = "fullName department avatar isAvailable sellerProfile";

export const listServices = asyncHandler(async (req, res) => {
  await backfillMissingServices();

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 20),
  );
  const filter = { status: "active" };
  const viewerId = req.user?.user_id ?? req.user?._id;
  if (viewerId && mongoose.isValidObjectId(viewerId)) {
    filter.owner = { $ne: viewerId };
  }

  if (typeof req.query.category === "string" && req.query.category.trim()) {
    filter.category = req.query.category.trim();
  }
  if (typeof req.query.search === "string" && req.query.search.trim()) {
    const escaped = req.query.search
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: new RegExp(escaped, "i") },
      { description: new RegExp(escaped, "i") },
    ];
  }

  const [services, total] = await Promise.all([
    Service.find(filter)
      .populate("owner", providerFields)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Service.countDocuments(filter),
  ]);

  res.json({ services, page, limit, total, pages: Math.ceil(total / limit) });
});

export const getService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId))
    throw new HttpError(400, "Invalid service ID.");
  const service = await Service.findOne({
    _id: req.params.serviceId,
    status: "active",
  }).populate("owner", providerFields);
  if (!service) throw new HttpError(404, "Service not found.");
  res.json({ service });
});

export const createService = asyncHandler(async (req, res) => {
  if (
    req.user.role !== "seller" ||
    req.user.sellerProfile?.kind !== "service"
  ) {
    throw new HttpError(
      403,
      "Complete service seller setup before posting a service.",
    );
  }

  const service = await Service.create({
    owner: req.user._id,
    title: requireText(req.body.title, "Service title", { min: 3, max: 140 }),
    category: requireText(req.body.category, "Service category", { max: 80 }),
    description: requireText(req.body.description, "Service description", {
      min: 30,
      max: 4000,
    }),
    price: requirePositiveNumber(req.body.price, "Service price"),
    delivery: req.body.delivery
      ? requireText(req.body.delivery, "Delivery estimate", { max: 120 })
      : "To be agreed",
    ...(req.file
      ? { image: await uploadImage(req.file, `services/${req.user.id}`) }
      : {}),
  });

  res.status(201).json({ service });
});

export const updateService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId))
    throw new HttpError(400, "Invalid service ID.");
  const service = await Service.findById(req.params.serviceId);
  if (!service) throw new HttpError(404, "Service not found.");
  if (!service.owner.equals(req.user._id))
    throw new HttpError(403, "You can only edit your own service.");

  const updates = {};
  if (req.body.title !== undefined)
    updates.title = requireText(req.body.title, "Service title", {
      min: 3,
      max: 140,
    });
  if (req.body.category !== undefined)
    updates.category = requireText(req.body.category, "Service category", {
      max: 80,
    });
  if (req.body.description !== undefined)
    updates.description = requireText(
      req.body.description,
      "Service description",
      { min: 30, max: 4000 },
    );
  if (req.body.price !== undefined)
    updates.price = requirePositiveNumber(req.body.price, "Service price");
  if (req.body.delivery !== undefined)
    updates.delivery = requireText(req.body.delivery, "Delivery estimate", {
      max: 120,
    });
  if (req.body.status !== undefined) {
    if (!["active", "paused"].includes(req.body.status))
      throw new HttpError(400, "Status must be active or paused.");
    updates.status = req.body.status;
  }

  const previousImage = req.file ? service.image?.publicId : null;
  if (req.file)
    updates.image = await uploadImage(req.file, `services/${req.user.id}`);
  Object.assign(service, updates);
  await service.save();
  if (previousImage) await deleteImage(previousImage);
  res.json({ service });
});

export const deleteService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId))
    throw new HttpError(400, "Invalid service ID.");
  const service = await Service.findById(req.params.serviceId);
  if (!service) throw new HttpError(404, "Service not found.");
  if (!service.owner.equals(req.user._id))
    throw new HttpError(403, "You can only delete your own service.");

  await service.deleteOne();
  if (service.image?.publicId) await deleteImage(service.image.publicId);
  res.status(204).end();
});

import Service from "../models/Service.js";
import User from "../models/User.js";

/**
 * Ensures a service seller's User.sellerProfile has a corresponding Service document
 * so they appear on the Services listing page and can be contacted via /services/:id.
 */
export async function syncUserServiceOffer(user) {
  if (!user?._id) return null;
  const isServiceSeller =
    user.role === "seller" && user.sellerProfile?.kind === "service";

  if (!isServiceSeller) return null;

  const { title, category, description, startingPrice } = user.sellerProfile;
  if (!title || !category || !description || startingPrice === undefined) {
    return null;
  }

  const status = user.isAvailable === false ? "paused" : "active";
  const existing = await Service.findOne({ owner: user._id }).sort({
    createdAt: 1,
  });

  if (existing) {
    existing.title = title;
    existing.category = category;
    existing.description = description;
    existing.price = startingPrice;
    existing.status = status;
    await existing.save();
    return existing;
  }

  return Service.create({
    owner: user._id,
    title,
    category,
    description,
    price: startingPrice,
    status,
  });
}

/**
 * Backfills Service documents for existing service sellers who don't have one yet.
 */
export async function backfillMissingServices() {
  const existingOwners = await Service.distinct("owner");
  const missingSellers = await User.find({
    _id: { $nin: existingOwners },
    role: "seller",
    "sellerProfile.kind": "service",
  });

  if (!missingSellers.length) return;
  await Promise.all(missingSellers.map((seller) => syncUserServiceOffer(seller)));
}

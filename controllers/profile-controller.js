import mongoose from "mongoose";
import User from "../models/User.js";
import Job from "../models/Job.js";
import Payment from "../models/Payment.js";
import Proposal from "../models/Proposal.js";
import { deleteImage, uploadImage } from "../config/cloudinary.js";
import { asyncHandler, HttpError, requireText } from "../utils/http.js";
import { normalizeSellerProfile } from "../utils/seller-profile.js";
import { syncUserServiceOffer } from "../utils/sync-service.js";
import { toProfileUser, toPublicUser } from "../utils/user-view.js";

const requireServiceSeller = (user) => {
  if (user.role !== "seller" || user.sellerProfile?.kind !== "service") {
    throw new HttpError(
      403,
      "This action is available to service sellers only.",
    );
  }
};

function parseTools(value) {
  if (value === undefined || value === "") return [];
  try {
    const tools = typeof value === "string" ? JSON.parse(value) : value;
    if (
      !Array.isArray(tools) ||
      tools.some((tool) => typeof tool !== "string")
    ) {
      throw new Error();
    }
    return tools
      .map((tool) => tool.trim())
      .filter(Boolean)
      .slice(0, 8);
  } catch {
    throw new HttpError(400, "Tools must be a JSON array of strings.");
  }
}

export const getMyProfile = asyncHandler(async (req, res) => {
  try {
    const user = await User.findById(req.user.user_id);
    res.json({ user: toPublicUser(user) });
  } catch (error) {
    res.status(500).json(error);
  }
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.fullName !== undefined) {
    updates.fullName = requireText(req.body.fullName, "Full name", {
      min: 2,
      max: 100,
    });
  }
  if (req.body.department !== undefined) {
    updates.department = requireText(req.body.department, "Department", {
      max: 120,
    });
  }
  if (!Object.keys(updates).length)
    throw new HttpError(400, "No profile details were provided.");

  const user = await User.findByIdAndUpdate(
    req.user.user_id,
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(404, "Profile not found.");

  res.json({ user: toPublicUser(user) });
});

export const updateRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (role !== "buyer" && role !== "seller") {
    throw new HttpError(400, "Role must be buyer or seller.");
  }

  const updates = { role };
  if (role === "seller") {
    updates.sellerProfile = normalizeSellerProfile(req.body.sellerProfile);
  }
  const user = await User.findByIdAndUpdate(
    req.user.user_id,
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(404, "Profile not found.");
  await syncUserServiceOffer(user);
  res.json({ user: toPublicUser(user) });
});

export const updateAvailability = asyncHandler(async (req, res) => {
  if (typeof req.body.isAvailable !== "boolean") {
    throw new HttpError(400, "isAvailable must be a boolean.");
  }

  const user = await User.findOneAndUpdate(
    { _id: req.user.user_id, role: "seller" },
    { $set: { isAvailable: req.body.isAvailable } },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(403, "Only sellers can change availability.");
  await syncUserServiceOffer(user);
  res.json({ isAvailable: user.isAvailable });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose an image to upload.");
  const existingUser = await User.findById(req.user.user_id).select("avatar");
  if (!existingUser) throw new HttpError(404, "Profile not found.");
  const avatar = await uploadImage(req.file, "avatars");
  const user = await User.findByIdAndUpdate(
    req.user.user_id,
    { $set: { avatar } },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(404, "Profile not found.");
  if (existingUser.avatar?.publicId)
    await deleteImage(existingUser.avatar.publicId);
  res.json({ avatar: user.avatar, user: toPublicUser(user) });
});

export const deleteAvatar = asyncHandler(async (req, res) => {
  const existingUser = await User.findById(req.user.user_id).select("avatar");
  if (!existingUser) throw new HttpError(404, "Profile not found.");
  const user = await User.findByIdAndUpdate(
    req.user.user_id,
    { $unset: { avatar: 1 } },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(404, "Profile not found.");
  if (existingUser.avatar?.publicId)
    await deleteImage(existingUser.avatar.publicId);
  res.json({ user: toPublicUser(user) });
});

export const updateSellerProfile = asyncHandler(async (req, res) => {
  const sellerProfile = normalizeSellerProfile(req.body);
  const user = await User.findOneAndUpdate(
    { _id: req.user.user_id, role: "seller" },
    { $set: { sellerProfile } },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(403, "Switch to seller mode first.");
  await syncUserServiceOffer(user);
  res.json({
    sellerProfile: user.sellerProfile,
    user: toPublicUser(user),
  });
});

export const addPortfolioProject = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "A project image is required.");
  const owner = await User.findById(req.user.user_id);
  if (!owner) throw new HttpError(404, "Profile not found.");
  requireServiceSeller(owner);
  const title = requireText(req.body.title, "Project title", {
    min: 3,
    max: 120,
  });
  const description = requireText(req.body.description, "Project description", {
    min: 20,
    max: 3000,
  });
  const image = await uploadImage(req.file, `portfolio/${req.user.user_id}`);

  const user = await User.findByIdAndUpdate(
    req.user.user_id,
    {
      $push: {
        "sellerProfile.projects": {
          title,
          description,
          tools: parseTools(req.body.tools),
          image,
        },
      },
    },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(404, "Profile not found.");
  const project = user.sellerProfile.projects.at(-1);
  res.status(201).json({ project });
});

export const updatePortfolioProject = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.projectId)) {
    throw new HttpError(400, "Invalid project ID.");
  }

  const owner = await User.findById(req.user.user_id);
  if (!owner) throw new HttpError(404, "Profile not found.");
  requireServiceSeller(owner);
  const project = owner.sellerProfile.projects.id(req.params.projectId);
  if (!project) throw new HttpError(404, "Portfolio project not found.");

  const updates = {};
  if (req.body.title !== undefined) {
    updates["sellerProfile.projects.$.title"] = requireText(
      req.body.title,
      "Project title",
      {
        min: 3,
        max: 120,
      },
    );
  }
  if (req.body.description !== undefined) {
    updates["sellerProfile.projects.$.description"] = requireText(
      req.body.description,
      "Project description",
      {
        min: 20,
        max: 3000,
      },
    );
  }
  if (req.body.tools !== undefined) {
    updates["sellerProfile.projects.$.tools"] = parseTools(req.body.tools);
  }

  let previousImageId;
  if (req.file) {
    previousImageId = project.image.publicId;
    updates["sellerProfile.projects.$.image"] = await uploadImage(
      req.file,
      `portfolio/${req.user.user_id}`,
    );
  }

  const user = await User.findOneAndUpdate(
    {
      _id: req.user.user_id,
      role: "seller",
      "sellerProfile.kind": "service",
      "sellerProfile.projects._id": req.params.projectId,
    },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!user) throw new HttpError(404, "Portfolio project not found.");
  if (previousImageId) await deleteImage(previousImageId);
  res.json({ project: user.sellerProfile.projects.id(req.params.projectId) });
});

export const deletePortfolioProject = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.projectId)) {
    throw new HttpError(400, "Invalid project ID.");
  }

  const owner = await User.findById(req.user.user_id);
  if (!owner) throw new HttpError(404, "Profile not found.");
  requireServiceSeller(owner);
  const project = owner.sellerProfile.projects.id(req.params.projectId);
  if (!project) throw new HttpError(404, "Portfolio project not found.");
  const publicId = project.image?.publicId;
  const user = await User.findByIdAndUpdate(
    req.user.user_id,
    { $pull: { "sellerProfile.projects": { _id: req.params.projectId } } },
    { new: true },
  );
  if (!user) throw new HttpError(404, "Profile not found.");
  if (publicId) await deleteImage(publicId);
  res.status(204).end();
});

export const getPublicProfile = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId))
    throw new HttpError(400, "Invalid profile ID.");
  const user = await User.findById(req.params.userId);
  if (!user) throw new HttpError(404, "Profile not found.");

  let pendingJobs = [];
  let pendingPayment = 0;
  let totalReceived = 0;
  if (user.role === "seller") {
    const [proposals, pending, received] = await Promise.all([
      Proposal.find({
        seller: user._id,
        status: { $in: ["pending", "accepted"] },
      })
        .populate({
          path: "job",
          match: { status: { $in: ["open", "in-progress"] } },
          select: "title category status",
        })
        .lean(),
      Payment.aggregate([
        { $match: { seller: user._id, status: "successful", releasedAt: null } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      Payment.aggregate([
        {
          $match: {
            seller: user._id,
            status: "successful",
            releasedAt: { $ne: null },
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
    ]);
    pendingJobs = proposals
      .filter((proposal) => proposal.job)
      .map((proposal) => ({
        id: proposal.job._id,
        title: proposal.job.title,
        category: proposal.job.category,
        status: proposal.status === "accepted" ? "in-progress" : "pending",
      }));
    pendingPayment = pending[0]?.total ?? 0;
    totalReceived = received[0]?.total ?? 0;
  }

  res.json({
    user: toProfileUser(user),
    pendingJobs,
    pendingPayment,
    totalReceived,
  });
});

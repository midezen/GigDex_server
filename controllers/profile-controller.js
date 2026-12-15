import mongoose from "mongoose";
import User from "../models/User.js";
import Job from "../models/Job.js";
import Proposal from "../models/Proposal.js";
import { deleteImage, uploadImage } from "../config/cloudinary.js";
import { asyncHandler, HttpError, requireText } from "../utils/http.js";
import { normalizeSellerProfile } from "../utils/seller-profile.js";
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
// ll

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

  Object.assign(req.user, updates);
  await req.user.save();
  res.json({ user: toPublicUser(req.user) });
});

export const updateRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (role !== "buyer" && role !== "seller") {
    throw new HttpError(400, "Role must be buyer or seller.");
  }

  if (role === "seller") {
    req.user.sellerProfile = normalizeSellerProfile(
      req.body.sellerProfile ?? req.user.sellerProfile,
    );
  }
  req.user.role = role;
  await req.user.save();
  res.json({ user: toPublicUser(req.user) });
});

export const updateAvailability = asyncHandler(async (req, res) => {
  if (req.user.role !== "seller")
    throw new HttpError(403, "Only sellers can change availability.");
  if (typeof req.body.isAvailable !== "boolean") {
    throw new HttpError(400, "isAvailable must be a boolean.");
  }

  req.user.isAvailable = req.body.isAvailable;
  await req.user.save();
  res.json({ isAvailable: req.user.isAvailable });
});

export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose an image to upload.");
  const previous = req.user.avatar?.publicId;
  req.user.avatar = await uploadImage(req.file, "avatars");
  await req.user.save();
  if (previous) await deleteImage(previous);
  res.json({ avatar: req.user.avatar, user: toPublicUser(req.user) });
});

export const deleteAvatar = asyncHandler(async (req, res) => {
  const previous = req.user.avatar?.publicId;
  req.user.avatar = undefined;
  await req.user.save();
  if (previous) await deleteImage(previous);
  res.json({ user: toPublicUser(req.user) });
});

export const updateSellerProfile = asyncHandler(async (req, res) => {
  if (req.user.role !== "seller")
    throw new HttpError(403, "Switch to seller mode first.");
  req.user.sellerProfile = normalizeSellerProfile(req.body);
  await req.user.save();
  res.json({
    sellerProfile: req.user.sellerProfile,
    user: toPublicUser(req.user),
  });
});

export const addPortfolioProject = asyncHandler(async (req, res) => {
  requireServiceSeller(req.user);
  if (!req.file) throw new HttpError(400, "A project image is required.");
  const title = requireText(req.body.title, "Project title", {
    min: 3,
    max: 120,
  });
  const description = requireText(req.body.description, "Project description", {
    min: 20,
    max: 3000,
  });
  const image = await uploadImage(req.file, `portfolio/${req.user.id}`);

  req.user.sellerProfile.projects.push({
    title,
    description,
    tools: parseTools(req.body.tools),
    image,
  });
  await req.user.save();
  const project = req.user.sellerProfile.projects.at(-1);
  res.status(201).json({ project });
});

export const updatePortfolioProject = asyncHandler(async (req, res) => {
  requireServiceSeller(req.user);
  if (!mongoose.isValidObjectId(req.params.projectId)) {
    throw new HttpError(400, "Invalid project ID.");
  }

  const project = req.user.sellerProfile.projects.id(req.params.projectId);
  if (!project) throw new HttpError(404, "Portfolio project not found.");
  if (req.body.title !== undefined) {
    project.title = requireText(req.body.title, "Project title", {
      min: 3,
      max: 120,
    });
  }
  if (req.body.description !== undefined) {
    project.description = requireText(
      req.body.description,
      "Project description",
      {
        min: 20,
        max: 3000,
      },
    );
  }
  if (req.body.tools !== undefined) project.tools = parseTools(req.body.tools);

  let previousImage;
  if (req.file) {
    previousImage = project.image.publicId;
    project.image = await uploadImage(req.file, `portfolio/${req.user.id}`);
  }

  await req.user.save();
  if (previousImage) await deleteImage(previousImage);
  res.json({ project });
});

export const deletePortfolioProject = asyncHandler(async (req, res) => {
  requireServiceSeller(req.user);
  if (!mongoose.isValidObjectId(req.params.projectId)) {
    throw new HttpError(400, "Invalid project ID.");
  }

  const project = req.user.sellerProfile.projects.id(req.params.projectId);
  if (!project) throw new HttpError(404, "Portfolio project not found.");
  const publicId = project.image.publicId;
  project.deleteOne();
  await req.user.save();
  if (publicId) await deleteImage(publicId);
  res.status(204).end();
});

export const getPublicProfile = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId))
    throw new HttpError(400, "Invalid profile ID.");
  const user = await User.findById(req.params.userId);
  if (!user) throw new HttpError(404, "Profile not found.");

  let pendingJobs = [];
  if (user.role === "seller") {
    const proposals = await Proposal.find({
      seller: user._id,
      status: { $in: ["pending", "accepted"] },
    })
      .populate({
        path: "job",
        match: { status: { $in: ["open", "in-progress"] } },
        select: "title category status",
      })
      .lean();
    pendingJobs = proposals
      .filter((proposal) => proposal.job)
      .map((proposal) => ({
        id: proposal.job._id,
        title: proposal.job.title,
        category: proposal.job.category,
        status: proposal.status === "accepted" ? "in-progress" : "pending",
      }));
  }

  res.json({ user: toProfileUser(user), pendingJobs });
});

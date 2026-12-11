import { Router } from "express";
import {
  addPortfolioProject,
  deleteAvatar,
  deletePortfolioProject,
  getMyProfile,
  getPublicProfile,
  updateAvailability,
  updateMyProfile,
  updateRole,
  updateSellerProfile,
  updatePortfolioProject,
  uploadAvatar,
} from "../controllers/profile-controller.js";
import { requireAuth } from "../middleware/auth.js";
import { imageUpload } from "../middleware/upload.js";

const router = Router();

router.get("/me", requireAuth, getMyProfile);
router.patch("/me", requireAuth, updateMyProfile);
router.patch("/me/role", requireAuth, updateRole);
router.patch("/me/availability", requireAuth, updateAvailability);
router.put("/me/seller-profile", requireAuth, updateSellerProfile);
router.post(
  "/me/avatar",
  requireAuth,
  imageUpload.single("image"),
  uploadAvatar,
);
router.delete("/me/avatar", requireAuth, deleteAvatar);
router.post(
  "/me/portfolio",
  requireAuth,
  imageUpload.single("image"),
  addPortfolioProject,
);
router.patch(
  "/me/portfolio/:projectId",
  requireAuth,
  imageUpload.single("image"),
  updatePortfolioProject,
);
router.delete("/me/portfolio/:projectId", requireAuth, deletePortfolioProject);
router.get("/:userId", getPublicProfile);

export default router;

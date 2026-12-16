import { Router } from "express";
import {
  createJob,
  createProposal,
  getJob,
  listJobs,
  listMyJobs,
  listMyProposals,
  markJobDone,
  updateProposalStatus,
} from "../controllers/job-controller.js";
import { requireAuth } from "../middleware/auth.js";
import { optionalAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", listJobs);
router.get("/mine", requireAuth, listMyJobs);
router.get("/proposals/mine", requireAuth, listMyProposals);
router.post("/", requireAuth, createJob);
router.get("/:jobId", optionalAuth, getJob);
router.patch("/:jobId/complete", requireAuth, markJobDone);
router.post("/:jobId/proposals", requireAuth, createProposal);
router.patch(
  "/:jobId/proposals/:proposalId",
  requireAuth,
  updateProposalStatus,
);

export default router;

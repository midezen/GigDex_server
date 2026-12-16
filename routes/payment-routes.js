import { Router } from "express";
import {
  createJobPaymentCheckout,
  getPaymentSummary,
  novacWebhook,
  verifyJobPayment,
} from "../controllers/payment-controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/novac/webhook", novacWebhook);
router.get("/summary", requireAuth, getPaymentSummary);
router.post(
  "/jobs/:jobId/proposals/:proposalId/checkout",
  requireAuth,
  createJobPaymentCheckout,
);
router.get("/:reference/verify", requireAuth, verifyJobPayment);

export default router;

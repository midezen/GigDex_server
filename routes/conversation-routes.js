import { Router } from "express";
import {
  getConversation,
  listConversations,
  sendMessage,
  startServiceConversation,
} from "../controllers/conversation-controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);
router.get("/", listConversations);
router.post("/services/:serviceId", startServiceConversation);
router.get("/:conversationId", getConversation);
router.post("/:conversationId/messages", sendMessage);

export default router;

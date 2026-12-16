import { Router } from "express";
import {
  createService,
  deleteService,
  getService,
  listServices,
  updateService,
} from "../controllers/service-controller.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { imageUpload } from "../middleware/upload.js";

const router = Router();

router.get("/", optionalAuth, listServices);
router.get("/:serviceId", getService);
router.post("/", requireAuth, imageUpload.single("image"), createService);
router.patch(
  "/:serviceId",
  requireAuth,
  imageUpload.single("image"),
  updateService,
);
router.delete("/:serviceId", requireAuth, deleteService);

export default router;

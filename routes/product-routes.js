import { Router } from "express";
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
} from "../controllers/product-controller.js";
import { requireAuth } from "../middleware/auth.js";
import { imageUpload } from "../middleware/upload.js";

const router = Router();

router.get("/", listProducts);
router.get("/:productId", getProduct);
router.post("/", requireAuth, imageUpload.single("image"), createProduct);
router.patch(
  "/:productId",
  requireAuth,
  imageUpload.single("image"),
  updateProduct,
);
router.delete("/:productId", requireAuth, deleteProduct);

export default router;

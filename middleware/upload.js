import multer from "multer";
import { HttpError } from "../utils/http.js";

const imageTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (!imageTypes.has(file.mimetype)) {
      callback(new HttpError(415, "Upload a JPEG, PNG, WebP, or AVIF image."));
      return;
    }
    callback(null, true);
  },
});

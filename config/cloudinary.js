import { v2 as cloudinary } from "cloudinary";
import { HttpError } from "../utils/http.js";

const cloudName = (process.env.CLOUDINARY_CLOUD_NAME ?? "")
  .trim()
  .replace(/^@/, "");
const apiKey = (process.env.CLOUDINARY_API_KEY ?? "").trim();
const apiSecret = (process.env.CLOUDINARY_API_SECRET ?? "").trim();

export const isCloudinaryConfigured = Boolean(cloudName && apiKey && apiSecret);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
}

export async function uploadImage(file, folder) {
  if (!isCloudinaryConfigured) {
    throw new HttpError(
      503,
      "Image uploads are not configured on this server.",
    );
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `gigdex/${folder}`,
        resource_type: "image",
        transformation: [
          { width: 1800, height: 1800, crop: "limit" },
          { quality: "auto", fetch_format: "auto" },
        ],
      },
      (error, result) => {
        if (error) {
          console.error("Cloudinary upload error:", error.message ?? error);
          return reject(
            new HttpError(502, "Cloudinary could not store this image."),
          );
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );

    stream.end(file.buffer);
  });
}

export async function deleteImage(publicId) {
  if (!publicId || !isCloudinaryConfigured) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch {
    return;
  }
}

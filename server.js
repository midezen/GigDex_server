import express from "express";
import mongoose from "mongoose";
import "dotenv/config";
import cors from "cors";
import { pathToFileURL } from "node:url";
import authRoutes from "./routes/auth-routes.js";
import profileRoutes from "./routes/profile-routes.js";
import serviceRoutes from "./routes/service-routes.js";
import productRoutes from "./routes/product-routes.js";
import jobRoutes from "./routes/job-routes.js";
import conversationRoutes from "./routes/conversation-routes.js";
import paymentRoutes from "./routes/payment-routes.js";
import Session from "./models/Session.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { assertJwtConfiguration } from "./utils/jwt.js";

const app = express();
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (trustProxyHops > 0) app.set("trust proxy", trustProxyHops);
const port = Number(process.env.PORT ?? 5000);
const defaultOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://gigdex-chi.vercel.app",
];
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim())
  : defaultOrigins;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin))
        return callback(null, true);
      callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  }),
);
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    database:
      mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/services", serviceRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/jobs", jobRoutes);
app.use("/api/v1/conversations", conversationRoutes);
app.use("/api/v1/payments", paymentRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export async function startServer() {
  if (!process.env.MONGO_URI)
    throw new Error("MONGO_URI is required to start GigDex Server.");
  assertJwtConfiguration();
  await mongoose.connect(process.env.MONGO_URI);

  const sessionIndexes = await Session.collection.indexes();
  const obsoleteUniqueUserIndex = sessionIndexes.find(
    (index) =>
      index.unique &&
      index.key.user === 1 &&
      Object.keys(index.key).length === 1,
  );
  if (obsoleteUniqueUserIndex) {
    await Session.collection.dropIndex(obsoleteUniqueUserIndex.name);
  }
  await Session.createIndexes();

  return app.listen(port, () => {
    console.log(`GigDex API listening on port ${port}`);
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  startServer().catch((error) => {
    console.error("GigDex API failed to start:", error.message);
    process.exitCode = 1;
  });
}

export default app;

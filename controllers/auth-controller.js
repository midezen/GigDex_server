import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Session from "../models/Session.js";
import { asyncHandler, HttpError, requireText } from "../utils/http.js";
import { isOauStudentEmail } from "../utils/student-email.js";
import { normalizeSellerProfile } from "../utils/seller-profile.js";
import { toPublicUser } from "../utils/user-view.js";
import {
  assertJwtConfiguration,
  hashSessionId,
  SESSION_SECONDS,
  signAccessToken,
} from "../utils/jwt.js";

async function createSession(user) {
  const sessionId = randomBytes(32).toString("base64url");
  const token = signAccessToken(user._id, sessionId);
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
  await Session.create({
    user: user._id,
    sessionIdHash: hashSessionId(sessionId),
    expiresAt,
  });
  return { token, expiresAt };
}

export const register = asyncHandler(async (req, res) => {
  const fullName = requireText(req.body.fullName, "Full name", {
    min: 2,
    max: 100,
  });
  const email = requireText(req.body.email, "OAU student email", {
    min: 3,
    max: 254,
  }).toLowerCase();
  const department = requireText(req.body.department, "Department", {
    max: 120,
  });
  const password = requireText(req.body.password, "Password", {
    min: 8,
    max: 128,
  });
  const role = req.body.role ?? "buyer";

  if (!isOauStudentEmail(email)) {
    throw new HttpError(
      400,
      "Use an OAU-issued student email ending in oauife.edu.ng.",
    );
  }
  if (role !== "buyer" && role !== "seller") {
    throw new HttpError(400, "Role must be buyer or seller.");
  }

  const sellerProfile =
    role === "seller"
      ? normalizeSellerProfile(req.body.sellerProfile)
      : undefined;
  assertJwtConfiguration();

  if (await User.exists({ email })) {
    throw new HttpError(
      409,
      "An account with this email already exists. Log in instead.",
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    fullName,
    email,
    department,
    passwordHash,
    role,
    ...(sellerProfile ? { sellerProfile } : {}),
  });
  let session;
  try {
    session = await createSession(user);
  } catch (error) {
    try {
      await User.deleteOne({ _id: user._id });
    } catch (cleanupError) {
      console.error(
        "Failed to clean up user after session creation failed:",
        cleanupError,
      );
    }
    throw error;
  }

  res.status(201).json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: toPublicUser(user),
  });
});

export const login = asyncHandler(async (req, res) => {
  const email = requireText(req.body.email, "Email", {
    min: 3,
    max: 254,
  }).toLowerCase();
  const password = requireText(req.body.password, "Password", {
    min: 1,
    max: 128,
  });
  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, "Email or password is incorrect.");
  }

  const session = await createSession(user);
  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: toPublicUser(user),
  });
});

export const logout = asyncHandler(async (req, res) => {
  await req.authSession.deleteOne();
  res.status(204).end();
});

import jwt from "jsonwebtoken";
import Session from "../models/Session.js";
import { asyncHandler, HttpError } from "../utils/http.js";
import { hashSessionId, verifyAccessToken } from "../utils/jwt.js";

async function findSession(token) {
  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch (error) {
    if (
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.NotBeforeError
    ) {
      throw new HttpError(401, "Your access token is invalid or expired.");
    }
    throw error;
  }

  const session = await Session.findOne({
    sessionIdHash: hashSessionId(claims.sessionId),
    user: claims.userId,
  }).populate("user");
  if (!session || session.expiresAt <= new Date() || !session.user) {
    throw new HttpError(401, "Your session has expired. Sign in again.");
  }
  return session;
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.headers["authorization"].split(" ")[1];

  if (!token) return _res.status(404).json("You are not logged in");

  jwt.verify(token, process.env.JWT_SECRET, (err, data) => {
    if (err) {
      _res.status(401).json({ message: "Unauthorized: Your token is invalid" });
    }

    req.user = data;
    next();
  });
  // const authorization = req.get("authorization") ?? "";
  // const [scheme, token, extra] = authorization.split(" ");

  // if (scheme?.toLowerCase() !== "bearer" || !token || extra) {
  //   throw new HttpError(401, "Sign in to continue.");
  // }

  // const session = await findSession(token);
  // req.user = session.user;
  // req.authSession = session;
  // next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const authorization = req.get("authorization") ?? "";
  const [scheme, token, extra] = authorization.split(" ");
  if (!authorization) return next();
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw new HttpError(401, "Your access token is invalid or expired.");
  }
  if (extra)
    throw new HttpError(401, "Your access token is invalid or expired.");

  const session = await findSession(token);
  req.user = session.user;
  req.authSession = session;
  next();
});

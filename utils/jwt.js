import { createHash } from "node:crypto";
import jwt from "jsonwebtoken";

export const JWT_ISSUER = "gigdex-api";
export const JWT_AUDIENCE = "gigdex-client";
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

export function hashSessionId(sessionId) {
  return createHash("sha256").update(sessionId).digest("hex");
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 characters.");
  }
  return secret;
}

export function assertJwtConfiguration() {
  getJwtSecret();
}

export function signAccessToken(userId, sessionId, secret = getJwtSecret()) {
  return jwt.sign({ userId }, secret, {
    algorithm: "HS256",
    subject: String(userId),
    jwtid: sessionId,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: SESSION_SECONDS,
  });
}

export function verifyAccessToken(token, secret = getJwtSecret()) {
  const claims = jwt.verify(token, secret, {
    algorithms: ["HS256"],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (
    typeof claims !== "object" ||
    typeof claims.sub !== "string" ||
    typeof claims.jti !== "string" ||
    typeof claims.exp !== "number"
  ) {
    throw new jwt.JsonWebTokenError("Required claims are missing.");
  }

  return {
    userId: claims.sub,
    sessionId: claims.jti,
    expiresAt: new Date(claims.exp * 1000),
  };
}

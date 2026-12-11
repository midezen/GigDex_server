import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import {
  JWT_AUDIENCE,
  JWT_ISSUER,
  SESSION_SECONDS,
  signAccessToken,
  verifyAccessToken,
} from "../utils/jwt.js";

const secret = "test-jwt-secret-with-more-than-thirty-two-characters";

test("access tokens include the expected identity and session claims", () => {
  const token = signAccessToken("user-id", "session-id", secret);
  const claims = jwt.decode(token);
  const verified = verifyAccessToken(token, secret);

  assert.equal(verified.userId, "user-id");
  assert.equal(verified.sessionId, "session-id");
  assert.equal(claims.iss, JWT_ISSUER);
  assert.equal(claims.aud, JWT_AUDIENCE);
  assert.equal(claims.exp - claims.iat, SESSION_SECONDS);
});

test("access-token verification rejects altered signatures", () => {
  const token = signAccessToken("user-id", "session-id", secret);
  const altered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;

  assert.throws(
    () => verifyAccessToken(altered, secret),
    jwt.JsonWebTokenError,
  );
});

test("access-token verification rejects expired JWTs", () => {
  const token = jwt.sign({ sub: "user-id", jti: "session-id" }, secret, {
    algorithm: "HS256",
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: -1,
  });

  assert.throws(() => verifyAccessToken(token, secret), jwt.TokenExpiredError);
});

import assert from "node:assert/strict";
import test from "node:test";
import { errorHandler } from "../middleware/error-handler.js";

test("duplicate email errors tell the user to log in", () => {
  let statusCode;
  let responseBody;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  errorHandler(
    { code: 11000, keyPattern: { email: 1 } },
    {},
    response,
    () => {},
  );

  assert.equal(statusCode, 409);
  assert.deepEqual(responseBody, {
    error: "An account with this email already exists. Log in instead.",
  });
});

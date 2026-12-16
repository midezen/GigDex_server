import assert from "node:assert/strict";
import test from "node:test";
import app from "../server.js";

test("health endpoint responds without connecting to Mongo", async (context) => {
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/health`);

  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "ok");
});

test("unknown routes return a consistent JSON 404", async (context) => {
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const response = await fetch(
    `http://127.0.0.1:${address.port}/not-an-api-route`,
  );

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Route not found." });
});

test("protected logout rejects requests without a bearer token", async (context) => {
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const response = await fetch(
    `http://127.0.0.1:${address.port}/api/v1/auth/logout`,
    {
      method: "POST",
    },
  );

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Sign in to continue." });
});

test("novac webhook rejects requests from untrusted IPs", async (context) => {
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const response = await fetch(
    `http://127.0.0.1:${address.port}/api/v1/payments/novac/webhook`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notify: "transaction", data: {} }),
    },
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: "Webhook source is not allowed.",
  });
});

import test from "node:test";
import assert from "node:assert/strict";

import { buildApp } from "../src/app.js";

test("health endpoint reports that the API process is available", async () => {
  const app = buildApp();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      status: "ok",
      service: "kachima-api",
    });
  } finally {
    await app.close();
  }
});

test("unknown routes use the common API error envelope", async () => {
  const app = buildApp();

  try {
    const response = await app.inject({
      method: "GET",
      url: "/does-not-exist",
    });

    assert.equal(response.statusCode, 404);
    const body = response.json();

    assert.equal(body.error.code, "NOT_FOUND");
    assert.equal(body.error.message, "Ressource introuvable.");
    assert.equal(typeof body.error.requestId, "string");
    assert.ok(body.error.requestId.length > 0);
  } finally {
    await app.close();
  }
});

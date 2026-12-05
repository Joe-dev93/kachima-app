import test from "node:test";
import assert from "node:assert/strict";

import { buildApp } from "../src/app.js";
import type { MessageApiServices } from "../src/messages/contracts.js";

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

test("unsupported media types return the documented 415 error envelope", async () => {
  const services: MessageApiServices = {
    async createMessage() {
      throw new Error("This service must not be called");
    },
    async authorizeMessageRead() {
      throw new Error("This service must not be called");
    },
    async revokeMessage() {
      throw new Error("This service must not be called");
    },
  };
  const app = buildApp(services);

  try {
    const response = await app.inject({
      method: "POST",
      url: "/v1/messages",
      headers: { "content-type": "application/xml" },
      payload: "<message/>",
    });

    assert.equal(response.statusCode, 415);
    assert.equal(response.json().error.code, "UNSUPPORTED_MEDIA_TYPE");
    assert.equal(typeof response.json().error.requestId, "string");
  } finally {
    await app.close();
  }
});

test("oversized request bodies return the documented 413 error envelope", async () => {
  const services: MessageApiServices = {
    async createMessage() {
      throw new Error("This service must not be called");
    },
    async authorizeMessageRead() {
      throw new Error("This service must not be called");
    },
    async revokeMessage() {
      throw new Error("This service must not be called");
    },
  };
  const app = buildApp(services);

  try {
    const response = await app.inject({
      method: "POST",
      url: "/v1/messages",
      payload: {
        clientRequestId: "request-1",
        accessCode: "4821",
        protectedUnlockMaterial: "x".repeat(1024 * 1024),
      },
    });

    assert.equal(response.statusCode, 413);
    assert.equal(response.json().error.code, "PAYLOAD_TOO_LARGE");
    assert.equal(typeof response.json().error.requestId, "string");
  } finally {
    await app.close();
  }
});

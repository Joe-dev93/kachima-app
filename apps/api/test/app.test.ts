import test from "node:test";
import assert from "node:assert/strict";

import { buildApp } from "../src/app.js";
import type { MessageApiServices } from "../src/messages/contracts.js";
import { MessageApplicationError } from "../src/messages/application-errors.js";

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


test("application access failures use one generic response without leaking details", async () => {
  const app = buildApp({
    async createMessage() {
      throw new MessageApplicationError("ACCESS_DENIED");
    },
    async authorizeMessageRead() {
      throw new MessageApplicationError("ACCESS_DENIED");
    },
    async revokeMessage() {
      throw new MessageApplicationError("ACCESS_DENIED");
    },
  });

  try {
    const response = await app.inject({
      method: "POST",
      url: "/v1/messages",
      payload: {
        clientRequestId: "request-1",
        accessCode: "4821",
        protectedUnlockMaterial: "opaque-data",
      },
    });

    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.json().error.code, "GENERIC_ACCESS_DENIED");
    assert.equal(response.json().error.message, "Accès impossible.");
    assert.equal("stack" in response.json().error, false);
    assert.equal("details" in response.json().error, false);
  } finally {
    await app.close();
  }
});

test("application conflict and rate-limit failures map to documented HTTP statuses", async () => {
  const cases = [
    { code: "CONFLICT" as const, status: 409, responseCode: "CONFLICT" },
    { code: "RATE_LIMITED" as const, status: 429, responseCode: "RATE_LIMITED" },
  ];

  for (const item of cases) {
    const app = buildApp({
      async createMessage() {
        throw new MessageApplicationError(item.code);
      },
      async authorizeMessageRead() {
        throw new MessageApplicationError(item.code);
      },
      async revokeMessage() {
        throw new MessageApplicationError(item.code);
      },
    });

    try {
      const response = await app.inject({
        method: "POST",
        url: "/v1/messages",
        payload: {
          clientRequestId: "request-1",
          accessCode: "4821",
          protectedUnlockMaterial: "opaque-data",
        },
      });

      assert.equal(response.statusCode, item.status);
      assert.equal(response.json().error.code, item.responseCode);
    } finally {
      await app.close();
    }
  }
});

import test from "node:test";
import assert from "node:assert/strict";

import { buildApp } from "../src/app.js";
import type { MessageApiServices } from "../src/messages/contracts.js";

function createServices(): MessageApiServices {
  return {
    async createMessage(input) {
      assert.equal(input.accessCode, "4821");
      return {
        messageReference: "opaque-reference",
        status: "active",
        createdAt: "2026-12-05T12:00:00Z",
        expiresAt: null,
        revocationCredential: "one-time-credential",
      };
    },
    async authorizeMessageRead(reference, input) {
      assert.equal(reference, "opaque-reference");
      assert.equal(input.accessCode, "4821");
      return {
        authorizationGrant: "opaque-grant",
        grantExpiresAt: "2026-12-05T12:02:00Z",
        accessState: "first_authorization",
      };
    },
    async revokeMessage(reference, input) {
      assert.equal(reference, "opaque-reference");
      assert.equal(input.revocationCredential, "one-time-credential");
      return {
        messageReference: reference,
        status: "revoked",
        revokedAt: "2026-12-05T12:01:00Z",
      };
    },
  };
}

test("message routes validate payloads and delegate to injected services", async () => {
  const app = buildApp(createServices());

  try {
    const created = await app.inject({
      method: "POST",
      url: "/v1/messages",
      payload: {
        clientRequestId: "request-1",
        accessCode: "4821",
        protectedUnlockMaterial: "opaque-protected-data",
        expiresAt: null,
      },
    });
    assert.equal(created.statusCode, 201);
    assert.equal(created.json().messageReference, "opaque-reference");

    const authorized = await app.inject({
      method: "POST",
      url: "/v1/messages/opaque-reference/authorize",
      payload: { readRequestId: "read-1", accessCode: "4821" },
    });
    assert.equal(authorized.statusCode, 200);
    assert.equal(authorized.json().accessState, "first_authorization");

    const revoked = await app.inject({
      method: "POST",
      url: "/v1/messages/opaque-reference/revoke",
      payload: { revocationCredential: "one-time-credential" },
    });
    assert.equal(revoked.statusCode, 200);
    assert.equal(revoked.json().status, "revoked");
  } finally {
    await app.close();
  }
});

test("message routes reject malformed access codes and unknown properties", async () => {
  const app = buildApp(createServices());

  try {
    const invalidCode = await app.inject({
      method: "POST",
      url: "/v1/messages",
      payload: {
        clientRequestId: "request-1",
        accessCode: "12a4",
        protectedUnlockMaterial: "opaque-protected-data",
      },
    });
    assert.equal(invalidCode.statusCode, 400);

    const forbiddenField = await app.inject({
      method: "POST",
      url: "/v1/messages",
      payload: {
        clientRequestId: "request-1",
        accessCode: "4821",
        protectedUnlockMaterial: "opaque-protected-data",
        plaintextMessage: "must-not-be-sent",
      },
    });
    assert.equal(forbiddenField.statusCode, 400);
  } finally {
    await app.close();
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";

const openApiPath = new URL("../../../../docs/openapi-v1.yaml", import.meta.url);
const openApiText = await readFile(fileURLToPath(openApiPath), "utf8");
const specification = parse(openApiText) as {
  openapi: string;
  components: { schemas: Record<string, object> };
};

assert.equal(specification.openapi, "3.1.0");

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

function schema(name: string) {
  const definition = specification.components.schemas[name];
  assert.ok(definition, `OpenAPI schema "${name}" must exist`);
  return ajv.compile(definition);
}

function expectValid(name: string, value: unknown) {
  const validate = schema(name);
  assert.equal(validate(value), true, JSON.stringify(validate.errors, null, 2));
}

function expectInvalid(name: string, value: unknown) {
  const validate = schema(name);
  assert.equal(validate(value), false, `Expected ${name} to reject ${JSON.stringify(value)}`);
}

const validCreateRequest = {
  clientRequestId: "client-request-123",
  accessCode: "4821",
  protectedUnlockMaterial: "opaque-protected-value",
  expiresAt: null,
};

test("CreateMessageRequest accepts the documented valid payload", () => {
  expectValid("CreateMessageRequest", validCreateRequest);
});

test("CreateMessageRequest rejects missing required fields and unknown properties", () => {
  expectInvalid("CreateMessageRequest", { accessCode: "4821" });
  expectInvalid("CreateMessageRequest", {
    ...validCreateRequest,
    photo: "must-not-be-sent-to-the-security-api",
  });
  expectInvalid("CreateMessageRequest", {
    ...validCreateRequest,
    plaintextMessage: "must-not-be-sent-to-the-security-api",
  });
});

test("CreateMessageRequest accepts only four ASCII digits", () => {
  for (const accessCode of ["123", "12345", "12a4", "12 4", "１２３４", "١٢٣٤"]) {
    expectInvalid("CreateMessageRequest", { ...validCreateRequest, accessCode });
  }
  expectValid("CreateMessageRequest", { ...validCreateRequest, accessCode: "0000" });
});

test("CreateMessageRequest validates an optional ISO date-time expiration", () => {
  expectValid("CreateMessageRequest", {
    ...validCreateRequest,
    expiresAt: "2026-12-05T12:00:00Z",
  });
  expectInvalid("CreateMessageRequest", {
    ...validCreateRequest,
    expiresAt: "not-a-date",
  });
});

test("CreateMessageResponse enforces the active initial state and required fields", () => {
  const response = {
    messageReference: "opaque-reference",
    status: "active",
    createdAt: "2026-12-05T12:00:00Z",
    expiresAt: null,
    revocationCredential: "one-time-secret",
  };
  expectValid("CreateMessageResponse", response);
  expectInvalid("CreateMessageResponse", { ...response, status: "consumed" });
  expectInvalid("CreateMessageResponse", {
    messageReference: "opaque-reference",
    status: "active",
    createdAt: "2026-12-05T12:00:00Z",
  });
});

test("AuthorizeMessageRequest accepts an optional challenge without defining its protocol", () => {
  expectValid("AuthorizeMessageRequest", {
    readRequestId: "read-request-123",
    accessCode: "4821",
  });
  expectValid("AuthorizeMessageRequest", {
    readRequestId: "read-request-123",
    accessCode: "4821",
    challengeResponse: null,
  });
  expectInvalid("AuthorizeMessageRequest", {
    readRequestId: "read-request-123",
    accessCode: "4821",
    photo: "forbidden",
  });
  expectInvalid("AuthorizeMessageRequest", {
    readRequestId: "read-request-123",
    accessCode: "482",
  });
});

test("AuthorizeMessageResponse limits access states to the documented values", () => {
  const base = {
    authorizationGrant: "opaque-temporary-grant",
    grantExpiresAt: "2026-12-05T12:02:00Z",
  };
  expectValid("AuthorizeMessageResponse", {
    ...base,
    accessState: "first_authorization",
  });
  expectValid("AuthorizeMessageResponse", {
    ...base,
    accessState: "subsequent_authorization",
  });
  expectInvalid("AuthorizeMessageResponse", {
    ...base,
    accessState: "active",
  });
});

test("RevokeMessageRequest requires a revocation credential and rejects extras", () => {
  expectValid("RevokeMessageRequest", {
    revocationCredential: "one-time-revocation-secret",
  });
  expectInvalid("RevokeMessageRequest", {});
  expectInvalid("RevokeMessageRequest", {
    revocationCredential: "secret",
    accessCode: "4821",
  });
});

test("RevokeMessageResponse enforces the revoked state", () => {
  const response = {
    messageReference: "opaque-reference",
    status: "revoked",
    revokedAt: "2026-12-05T12:00:00Z",
  };
  expectValid("RevokeMessageResponse", response);
  expectInvalid("RevokeMessageResponse", { ...response, status: "active" });
});

test("ApiError enforces the common error envelope", () => {
  expectValid("ApiError", {
    error: {
      code: "GENERIC_ACCESS_DENIED",
      message: "Accès impossible.",
      requestId: "correlation-id",
    },
  });
  expectInvalid("ApiError", {
    error: {
      code: "GENERIC_ACCESS_DENIED",
      message: "Accès impossible.",
    },
  });
});

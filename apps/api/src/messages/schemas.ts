const opaqueString = { type: "string", minLength: 1 } as const;

export const createMessageBodySchema = {
  type: "object",
  additionalProperties: false,
  required: ["clientRequestId", "accessCode", "protectedUnlockMaterial"],
  properties: {
    clientRequestId: opaqueString,
    accessCode: { type: "string", pattern: "^[0-9]{4}$" },
    protectedUnlockMaterial: opaqueString,
    expiresAt: {
      anyOf: [{ type: "string", format: "date-time" }, { type: "null" }],
    },
  },
} as const;

export const authorizeMessageBodySchema = {
  type: "object",
  additionalProperties: false,
  required: ["readRequestId", "accessCode"],
  properties: {
    readRequestId: opaqueString,
    accessCode: { type: "string", pattern: "^[0-9]{4}$" },
    challengeResponse: {
      anyOf: [{ type: "string" }, { type: "null" }],
    },
  },
} as const;

export const revokeMessageBodySchema = {
  type: "object",
  additionalProperties: false,
  required: ["revocationCredential"],
  properties: {
    revocationCredential: opaqueString,
  },
} as const;

export const messageReferenceParamsSchema = {
  type: "object",
  additionalProperties: false,
  required: ["messageReference"],
  properties: {
    messageReference: opaqueString,
  },
} as const;

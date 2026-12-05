import test from "node:test";
import assert from "node:assert/strict";

import { canTransitionMessageStatus } from "../src/message-lifecycle.js";
import type { MessageStatus } from "../src/message.js";

test("allows only draft to active for message activation", () => {
  assert.equal(canTransitionMessageStatus("draft", "active"), true);
  assert.equal(canTransitionMessageStatus("draft", "consumed"), false);
  assert.equal(canTransitionMessageStatus("draft", "expired"), false);
  assert.equal(canTransitionMessageStatus("draft", "revoked"), false);
});

test("allows active to consumed on the first authorization", () => {
  assert.equal(canTransitionMessageStatus("active", "consumed"), true);
});

test("allows active to revoked", () => {
  assert.equal(canTransitionMessageStatus("active", "revoked"), true);
});

test("allows expiration only when the explicit expiry time has been reached", () => {
  const expiresAt = "2026-12-05T12:00:00.000Z";

  assert.equal(
    canTransitionMessageStatus("active", "expired", {
      expiresAt,
      now: "2026-12-05T11:59:59.999Z",
    }),
    false,
  );
  assert.equal(
    canTransitionMessageStatus("active", "expired", {
      expiresAt,
      now: "2026-12-05T12:00:00.000Z",
    }),
    true,
  );
  assert.equal(
    canTransitionMessageStatus("active", "expired", {
      expiresAt,
      now: "2026-12-05T12:00:01.000Z",
    }),
    true,
  );
});

test("does not allow expiration without valid explicit timestamps", () => {
  assert.equal(canTransitionMessageStatus("active", "expired"), false);
  assert.equal(
    canTransitionMessageStatus("active", "expired", {
      expiresAt: "not-a-date",
      now: "2026-12-05T12:00:00.000Z",
    }),
    false,
  );
  assert.equal(
    canTransitionMessageStatus("active", "expired", {
      expiresAt: "2026-12-05T12:00:00.000Z",
      now: "not-a-date",
    }),
    false,
  );
});

test("terminal statuses cannot transition back to active or to another status", () => {
  const terminalStatuses: MessageStatus[] = ["consumed", "expired", "revoked"];

  for (const status of terminalStatuses) {
    for (const target of ["draft", "active", "consumed", "expired", "revoked"] as const) {
      assert.equal(
        canTransitionMessageStatus(status, target),
        false,
        `${status} -> ${target} must be forbidden`,
      );
    }
  }
});

test("active cannot return to draft or transition to itself", () => {
  assert.equal(canTransitionMessageStatus("active", "draft"), false);
  assert.equal(canTransitionMessageStatus("active", "active"), false);
});

test("subsequent read authorization is outside the message status transition model", () => {
  // A subsequent authorization does not reactivate a consumed message.
  assert.equal(canTransitionMessageStatus("consumed", "active"), false);
  assert.equal(canTransitionMessageStatus("consumed", "consumed"), false);
});

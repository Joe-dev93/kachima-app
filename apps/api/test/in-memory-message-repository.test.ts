import test from "node:test";
import assert from "node:assert/strict";

import {
  DuplicateMessageReferenceError,
  InMemoryMessageRepository,
  InvalidMessageRecordError,
} from "../src/messages/in-memory-message-repository.js";

const createdAt = new Date("2026-12-05T10:00:00.000Z");
const firstAccessAt = new Date("2026-12-05T10:01:00.000Z");

async function createMessage(
  repository: InMemoryMessageRepository,
  reference = "message-reference-1",
  expiresAt: Date | null = null,
) {
  return repository.create({ messageReference: reference, createdAt, expiresAt });
}

test("creates active metadata and returns defensive date copies", async () => {
  const repository = new InMemoryMessageRepository();
  const created = await createMessage(repository);

  assert.equal(created.status, "active");
  assert.equal(created.messageReference, "message-reference-1");
  assert.equal(created.firstAuthorizedAt, null);
  assert.equal(created.revokedAt, null);
  assert.ok(created.id.length > 0);

  created.createdAt.setUTCFullYear(2000);
  const stored = await repository.findByReference(created.messageReference);
  assert.equal(stored?.createdAt.toISOString(), createdAt.toISOString());
});

test("rejects duplicate references and invalid date ranges", async () => {
  const repository = new InMemoryMessageRepository();
  await createMessage(repository);

  await assert.rejects(
    () => createMessage(repository),
    DuplicateMessageReferenceError,
  );
  await assert.rejects(
    () =>
      repository.create({
        messageReference: "bad-expiry",
        createdAt,
        expiresAt: new Date("2026-12-05T09:59:59.000Z"),
      }),
    InvalidMessageRecordError,
  );
});

test("concurrent first authorizations produce exactly one first authorization", async () => {
  const repository = new InMemoryMessageRepository();
  await createMessage(repository);

  const results = await Promise.all([
    repository.registerAuthorization("message-reference-1", firstAccessAt),
    repository.registerAuthorization(
      "message-reference-1",
      new Date("2026-12-05T10:01:01.000Z"),
    ),
  ]);

  assert.equal(
    results.filter((result) => result.outcome === "first_authorization").length,
    1,
  );
  assert.equal(
    results.filter((result) => result.outcome === "subsequent_authorization").length,
    1,
  );

  const stored = await repository.findByReference("message-reference-1");
  assert.equal(stored?.status, "consumed");
  assert.equal(stored?.firstAuthorizedAt?.toISOString(), firstAccessAt.toISOString());
});

test("subsequent authorizations do not reset firstAuthorizedAt", async () => {
  const repository = new InMemoryMessageRepository();
  await createMessage(repository);
  await repository.registerAuthorization("message-reference-1", firstAccessAt);

  const later = new Date("2026-12-05T10:02:00.000Z");
  const result = await repository.registerAuthorization("message-reference-1", later);

  assert.equal(result.outcome, "subsequent_authorization");
  if (result.outcome === "subsequent_authorization") {
    assert.equal(
      result.message.firstAuthorizedAt?.toISOString(),
      firstAccessAt.toISOString(),
    );
    assert.equal(result.message.status, "consumed");
  }
});

test("expires an active message and denies authorization at the expiry boundary", async () => {
  const repository = new InMemoryMessageRepository();
  await createMessage(
    repository,
    "expires-now",
    new Date("2026-12-05T10:05:00.000Z"),
  );

  const result = await repository.registerAuthorization(
    "expires-now",
    new Date("2026-12-05T10:05:00.000Z"),
  );
  assert.equal(result.outcome, "expired");

  const stored = await repository.findByReference("expires-now");
  assert.equal(stored?.status, "expired");
});

test("revocation is idempotent and prevents later authorization", async () => {
  const repository = new InMemoryMessageRepository();
  await createMessage(repository);

  const at = new Date("2026-12-05T10:03:00.000Z");
  const revoked = await repository.revoke("message-reference-1", at);
  assert.equal(revoked.outcome, "revoked");

  const repeated = await repository.revoke("message-reference-1", at);
  assert.equal(repeated.outcome, "already_revoked");

  const authorization = await repository.registerAuthorization(
    "message-reference-1",
    new Date("2026-12-05T10:04:00.000Z"),
  );
  assert.equal(authorization.outcome, "revoked");

  const stored = await repository.findByReference("message-reference-1");
  assert.equal(stored?.status, "revoked");
  assert.equal(stored?.revokedAt?.toISOString(), at.toISOString());
});

test("does not allow revocation after first authorization", async () => {
  const repository = new InMemoryMessageRepository();
  await createMessage(repository);
  await repository.registerAuthorization("message-reference-1", firstAccessAt);

  const result = await repository.revoke(
    "message-reference-1",
    new Date("2026-12-05T10:02:00.000Z"),
  );
  assert.equal(result.outcome, "not_revocable");

  const stored = await repository.findByReference("message-reference-1");
  assert.equal(stored?.status, "consumed");
});

test("returns not_found for unknown references", async () => {
  const repository = new InMemoryMessageRepository();

  assert.equal(
    (await repository.findByReference("missing-reference")),
    null,
  );
  assert.equal(
    (await repository.registerAuthorization("missing-reference", firstAccessAt))
      .outcome,
    "not_found",
  );
  assert.equal(
    (await repository.revoke("missing-reference", firstAccessAt)).outcome,
    "not_found",
  );
});

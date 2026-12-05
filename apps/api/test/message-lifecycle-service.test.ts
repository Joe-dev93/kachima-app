import test from "node:test";
import assert from "node:assert/strict";

import { InMemoryMessageRepository } from "../src/messages/in-memory-message-repository.js";
import { MessageLifecycleService } from "../src/messages/message-lifecycle-service.js";

const createdAt = new Date("2026-12-05T10:00:00.000Z");
const authorizedAt = new Date("2026-12-05T10:01:00.000Z");

test("creates message metadata through the repository", async () => {
  const repository = new InMemoryMessageRepository();
  const service = new MessageLifecycleService(repository, () => createdAt);

  const message = await service.createActiveMessageMetadata({
    messageReference: "service-created-message",
    expiresAt: null,
  });

  assert.equal(message.messageReference, "service-created-message");
  assert.equal(message.status, "active");
  assert.equal(message.createdAt.toISOString(), createdAt.toISOString());
  assert.equal(await repository.count(), 1);
});

test("rejects an expiration date that is not later than the server creation time", async () => {
  const repository = new InMemoryMessageRepository();
  const service = new MessageLifecycleService(repository, () => createdAt);

  await assert.rejects(
    () =>
      service.createActiveMessageMetadata({
        messageReference: "service-expired-at-creation",
        expiresAt: new Date("2026-12-05T10:00:00.000Z"),
      }),
  );
  assert.equal(await repository.count(), 0);
});

test("registers an authorization using the injected clock", async () => {
  const repository = new InMemoryMessageRepository();
  await repository.create({
    messageReference: "service-authorized-message",
    createdAt,
    expiresAt: null,
  });
  const service = new MessageLifecycleService(repository, () => authorizedAt);

  const result = await service.registerVerifiedAuthorization(
    "service-authorized-message",
  );

  assert.equal(result.outcome, "first_authorization");
  if (result.outcome === "first_authorization") {
    assert.equal(
      result.message.firstAuthorizedAt.toISOString(),
      authorizedAt.toISOString(),
    );
  }
});

test("revokes a message using the injected clock", async () => {
  const repository = new InMemoryMessageRepository();
  await repository.create({
    messageReference: "service-revoked-message",
    createdAt,
    expiresAt: null,
  });
  const service = new MessageLifecycleService(repository, () => authorizedAt);

  const result = await service.revokeVerifiedMessage(
    "service-revoked-message",
  );

  assert.equal(result.outcome, "revoked");
  if (result.outcome === "revoked") {
    assert.equal(result.message.revokedAt?.toISOString(), authorizedAt.toISOString());
  }
});

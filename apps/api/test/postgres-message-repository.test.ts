import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { Pool } from "pg";

import {
  DuplicateMessageReferenceError,
  InvalidMessageRecordError,
} from "../src/messages/message-repository-errors.js";
import { PostgresMessageRepository } from "../src/messages/postgres-message-repository.js";

const databaseUrl = process.env.DATABASE_URL;

test(
  "PostgresMessageRepository preserves lifecycle invariants across concurrent calls",
  { skip: !databaseUrl },
  async (t) => {
    const pool = new Pool({ connectionString: databaseUrl });
    const repository = new PostgresMessageRepository(pool);
    const prefix = `pg-test-${randomUUID()}-`;
    const createdAt = new Date("2026-12-05T10:00:00.000Z");

    t.after(async () => {
      await pool.query("DELETE FROM messages WHERE message_reference LIKE $1", [
        `${prefix}%`,
      ]);
      await pool.end();
    });

    await t.test("creates metadata, reads it back and rejects duplicate references", async () => {
      const reference = `${prefix}create`;
      const created = await repository.create({
        messageReference: reference,
        createdAt,
        expiresAt: null,
      });

      assert.equal(created.status, "active");
      assert.equal(created.messageReference, reference);
      assert.equal(created.firstAuthorizedAt, null);
      assert.equal(created.revokedAt, null);
      assert.ok(created.id.length > 0);

      const loaded = await repository.findByReference(reference);
      assert.equal(loaded?.createdAt.toISOString(), createdAt.toISOString());
      assert.equal(await repository.findByReference(`${prefix}missing`), null);

      await assert.rejects(
        () =>
          repository.create({
            messageReference: reference,
            createdAt,
            expiresAt: null,
          }),
        DuplicateMessageReferenceError,
      );

      await assert.rejects(
        () =>
          repository.create({
            messageReference: `${prefix}invalid-expiry`,
            createdAt,
            expiresAt: createdAt,
          }),
        InvalidMessageRecordError,
      );
    });

    await t.test("serializes concurrent first authorizations across database connections", async () => {
      const reference = `${prefix}concurrent-auth`;
      await repository.create({
        messageReference: reference,
        createdAt,
        expiresAt: null,
      });

      const authorizedAt = new Date("2026-12-05T10:01:00.000Z");
      const results = await Promise.all(
        Array.from({ length: 16 }, () =>
          repository.registerAuthorization(reference, authorizedAt),
        ),
      );

      assert.equal(
        results.filter((result) => result.outcome === "first_authorization")
          .length,
        1,
      );
      assert.equal(
        results.filter((result) => result.outcome === "subsequent_authorization")
          .length,
        15,
      );

      const stored = await repository.findByReference(reference);
      assert.equal(stored?.status, "consumed");
      assert.equal(
        stored?.firstAuthorizedAt?.toISOString(),
        authorizedAt.toISOString(),
      );

      const revoked = await repository.revoke(
        reference,
        new Date("2026-12-05T10:02:00.000Z"),
      );
      assert.equal(revoked.outcome, "not_revocable");
    });

    await t.test("expires at the boundary and preserves consumed state after expiry", async () => {
      const activeReference = `${prefix}expires-active`;
      const expiry = new Date("2026-12-05T10:05:00.000Z");
      await repository.create({
        messageReference: activeReference,
        createdAt,
        expiresAt: expiry,
      });

      const expired = await repository.registerAuthorization(
        activeReference,
        expiry,
      );
      assert.equal(expired.outcome, "expired");
      assert.equal(
        (await repository.findByReference(activeReference))?.status,
        "expired",
      );

      const consumedReference = `${prefix}consumed-then-expired`;
      await repository.create({
        messageReference: consumedReference,
        createdAt,
        expiresAt: expiry,
      });
      await repository.registerAuthorization(
        consumedReference,
        new Date("2026-12-05T10:04:00.000Z"),
      );

      const later = await repository.registerAuthorization(
        consumedReference,
        expiry,
      );
      assert.equal(later.outcome, "expired");
      const stored = await repository.findByReference(consumedReference);
      assert.equal(stored?.status, "consumed");
      assert.equal(
        stored?.firstAuthorizedAt?.toISOString(),
        "2026-12-05T10:04:00.000Z",
      );
    });

    await t.test("makes concurrent revocation idempotent and denies later access", async () => {
      const reference = `${prefix}concurrent-revoke`;
      await repository.create({
        messageReference: reference,
        createdAt,
        expiresAt: null,
      });
      const revokedAt = new Date("2026-12-05T10:03:00.000Z");

      const results = await Promise.all([
        repository.revoke(reference, revokedAt),
        repository.revoke(reference, revokedAt),
      ]);
      assert.deepEqual(
        results.map((result) => result.outcome).sort(),
        ["already_revoked", "revoked"],
      );

      const authorization = await repository.registerAuthorization(
        reference,
        new Date("2026-12-05T10:04:00.000Z"),
      );
      assert.equal(authorization.outcome, "revoked");

      const stored = await repository.findByReference(reference);
      assert.equal(stored?.status, "revoked");
      assert.equal(stored?.revokedAt?.toISOString(), revokedAt.toISOString());
    });
  },
);

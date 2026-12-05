import { randomUUID } from "node:crypto";

import type { Pool, QueryResultRow } from "pg";

import {
  DuplicateMessageReferenceError,
  InvalidMessageRecordError,
} from "./message-repository-errors.js";
import type {
  AuthorizationRegistrationResult,
  MessageRepository,
  NewMessageRecord,
  PersistedMessage,
  PersistedMessageStatus,
  RevocationResult,
} from "./message-repository.js";

interface MessageRow extends QueryResultRow {
  id: string;
  message_reference: string;
  status: string;
  created_at: Date | string;
  expires_at: Date | string | null;
  first_authorized_at: Date | string | null;
  revoked_at: Date | string | null;
}

function isValidDate(value: Date): boolean {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? new Date(value) : new Date(value);
}

function mapMessage(row: MessageRow): PersistedMessage {
  const validStatuses: readonly string[] = [
    "active",
    "consumed",
    "expired",
    "revoked",
  ];
  if (!validStatuses.includes(row.status)) {
    throw new Error("Database returned an unsupported message status");
  }

  return {
    id: row.id,
    messageReference: row.message_reference,
    status: row.status as PersistedMessageStatus,
    createdAt: toDate(row.created_at),
    expiresAt: row.expires_at === null ? null : toDate(row.expires_at),
    firstAuthorizedAt:
      row.first_authorized_at === null
        ? null
        : toDate(row.first_authorized_at),
    revokedAt: row.revoked_at === null ? null : toDate(row.revoked_at),
  };
}

/**
 * PostgreSQL implementation of the metadata-only lifecycle repository.
 *
 * Every lifecycle transition is a conditional UPDATE. PostgreSQL row locking
 * and predicate re-evaluation make the transition atomic across API processes.
 * The Pool is owned and closed by the application composition root.
 */
export class PostgresMessageRepository implements MessageRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: NewMessageRecord): Promise<PersistedMessage> {
    if (!input.messageReference.trim()) {
      throw new InvalidMessageRecordError("messageReference must not be empty");
    }
    if (!isValidDate(input.createdAt)) {
      throw new InvalidMessageRecordError("createdAt must be a valid Date");
    }
    if (input.expiresAt !== null) {
      if (!isValidDate(input.expiresAt)) {
        throw new InvalidMessageRecordError("expiresAt must be a valid Date or null");
      }
      if (input.expiresAt.getTime() <= input.createdAt.getTime()) {
        throw new InvalidMessageRecordError("expiresAt must be later than createdAt");
      }
    }

    try {
      const result = await this.pool.query<MessageRow>(
        `INSERT INTO messages (
          id, message_reference, status, created_at, expires_at
        ) VALUES ($1, $2, 'active', $3, $4)
        RETURNING *`,
        [
          randomUUID(),
          input.messageReference,
          input.createdAt,
          input.expiresAt,
        ],
      );
      return mapMessage(result.rows[0]);
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505" &&
        "constraint" in error &&
        error.constraint === "messages_reference_unique"
      ) {
        throw new DuplicateMessageReferenceError(input.messageReference);
      }
      throw error;
    }
  }

  async findByReference(
    messageReference: string,
  ): Promise<PersistedMessage | null> {
    const result = await this.pool.query<MessageRow>(
      "SELECT * FROM messages WHERE message_reference = $1",
      [messageReference],
    );
    return result.rows[0] ? mapMessage(result.rows[0]) : null;
  }

  async registerAuthorization(
    messageReference: string,
    authorizedAt: Date,
  ): Promise<AuthorizationRegistrationResult> {
    if (!isValidDate(authorizedAt)) {
      throw new InvalidMessageRecordError("authorizedAt must be a valid Date");
    }

    // Exactly one concurrent caller can change active -> consumed.
    const first = await this.pool.query<MessageRow>(
      `UPDATE messages
       SET status = 'consumed', first_authorized_at = $2
       WHERE message_reference = $1
         AND status = 'active'
         AND (expires_at IS NULL OR expires_at > $2)
       RETURNING *`,
      [messageReference, authorizedAt],
    );
    if (first.rows[0]) {
      return { outcome: "first_authorization", message: mapMessage(first.rows[0]) };
    }

    // Materialize expiration only while the row is still active.
    const expired = await this.pool.query<MessageRow>(
      `UPDATE messages
       SET status = 'expired'
       WHERE message_reference = $1
         AND status = 'active'
         AND expires_at IS NOT NULL
         AND expires_at <= $2
       RETURNING *`,
      [messageReference, authorizedAt],
    );
    if (expired.rows[0]) return { outcome: "expired" };

    const current = await this.findByReference(messageReference);
    if (!current) return { outcome: "not_found" };
    if (current.status === "revoked") return { outcome: "revoked" };
    if (current.status === "expired") return { outcome: "expired" };

    // Match the in-memory adapter: a consumed message remains consumed after
    // expiry, but no authorization is granted at or after its expiry instant.
    if (
      current.expiresAt !== null &&
      current.expiresAt.getTime() <= authorizedAt.getTime()
    ) {
      return { outcome: "expired" };
    }
    if (current.status === "consumed") {
      return { outcome: "subsequent_authorization", message: current };
    }
    return { outcome: "not_authorizable" };
  }

  async revoke(
    messageReference: string,
    revokedAt: Date,
  ): Promise<RevocationResult> {
    if (!isValidDate(revokedAt)) {
      throw new InvalidMessageRecordError("revokedAt must be a valid Date");
    }

    // Revoke only an active, unexpired message. The conditional update is
    // atomic against concurrent authorization and competing revocation calls.
    const revoked = await this.pool.query<MessageRow>(
      `UPDATE messages
       SET status = 'revoked', revoked_at = $2
       WHERE message_reference = $1
         AND status = 'active'
         AND (expires_at IS NULL OR expires_at > $2)
       RETURNING *`,
      [messageReference, revokedAt],
    );
    if (revoked.rows[0]) {
      return { outcome: "revoked", message: mapMessage(revoked.rows[0]) };
    }

    const expired = await this.pool.query<MessageRow>(
      `UPDATE messages
       SET status = 'expired'
       WHERE message_reference = $1
         AND status = 'active'
         AND expires_at IS NOT NULL
         AND expires_at <= $2
       RETURNING *`,
      [messageReference, revokedAt],
    );
    if (expired.rows[0]) return { outcome: "not_revocable" };

    const current = await this.findByReference(messageReference);
    if (!current) return { outcome: "not_found" };
    if (current.status === "revoked") {
      return { outcome: "already_revoked", message: current };
    }
    return { outcome: "not_revocable" };
  }
}

import { randomUUID } from "node:crypto";

import type {
  AuthorizationRegistrationResult,
  MessageRepository,
  NewMessageRecord,
  PersistedMessage,
  PersistedMessageStatus,
  RevocationResult,
} from "./message-repository.js";

export class DuplicateMessageReferenceError extends Error {
  constructor(messageReference: string) {
    super(`Message reference already exists: ${messageReference}`);
    this.name = "DuplicateMessageReferenceError";
  }
}

export class InvalidMessageRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidMessageRecordError";
  }
}

function copyMessage(message: PersistedMessage): PersistedMessage {
  return {
    ...message,
    createdAt: new Date(message.createdAt),
    expiresAt: message.expiresAt ? new Date(message.expiresAt) : null,
    firstAuthorizedAt: message.firstAuthorizedAt
      ? new Date(message.firstAuthorizedAt)
      : null,
    revokedAt: message.revokedAt ? new Date(message.revokedAt) : null,
  };
}

function isValidDate(value: Date): boolean {
  return value instanceof Date && Number.isFinite(value.getTime());
}

/**
 * Deterministic in-memory adapter for repository contract tests and local
 * development. It is not durable and must never be used as production storage.
 *
 * Each state change is completed synchronously before the returned promise
 * settles, so concurrent calls in one Node.js process observe one ordering.
 * A PostgreSQL adapter must provide equivalent guarantees across processes.
 */
export class InMemoryMessageRepository implements MessageRepository {
  private readonly messages = new Map<string, PersistedMessage>();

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
    if (this.messages.has(input.messageReference)) {
      throw new DuplicateMessageReferenceError(input.messageReference);
    }

    const message: PersistedMessage = {
      id: randomUUID(),
      messageReference: input.messageReference,
      status: "active",
      createdAt: new Date(input.createdAt),
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      firstAuthorizedAt: null,
      revokedAt: null,
    };
    this.messages.set(message.messageReference, message);
    return copyMessage(message);
  }

  async findByReference(
    messageReference: string,
  ): Promise<PersistedMessage | null> {
    const message = this.messages.get(messageReference);
    return message ? copyMessage(message) : null;
  }

  async registerAuthorization(
    messageReference: string,
    authorizedAt: Date,
  ): Promise<AuthorizationRegistrationResult> {
    if (!isValidDate(authorizedAt)) {
      throw new InvalidMessageRecordError("authorizedAt must be a valid Date");
    }

    const message = this.messages.get(messageReference);
    if (!message) return { outcome: "not_found" };
    if (message.status === "revoked") return { outcome: "revoked" };
    if (message.status === "expired") return { outcome: "expired" };

    if (
      message.expiresAt !== null &&
      message.expiresAt.getTime() <= authorizedAt.getTime()
    ) {
      if (message.status === "active") {
        const expired: PersistedMessage = { ...message, status: "expired" };
        this.messages.set(messageReference, expired);
      }
      return { outcome: "expired" };
    }

    if (message.status === "consumed") {
      return {
        outcome: "subsequent_authorization",
        message: copyMessage(message),
      };
    }

    if (message.status !== "active") {
      return { outcome: "not_authorizable" };
    }

    const consumed: PersistedMessage = {
      ...message,
      status: "consumed",
      firstAuthorizedAt: new Date(authorizedAt),
    };
    this.messages.set(messageReference, consumed);
    return {
      outcome: "first_authorization",
      message: copyMessage(consumed),
    };
  }

  async revoke(
    messageReference: string,
    revokedAt: Date,
  ): Promise<RevocationResult> {
    if (!isValidDate(revokedAt)) {
      throw new InvalidMessageRecordError("revokedAt must be a valid Date");
    }

    const message = this.messages.get(messageReference);
    if (!message) return { outcome: "not_found" };
    if (message.status === "revoked") {
      return { outcome: "already_revoked", message: copyMessage(message) };
    }
    if (message.status !== "active") {
      return { outcome: "not_revocable" };
    }

    if (
      message.expiresAt !== null &&
      message.expiresAt.getTime() <= revokedAt.getTime()
    ) {
      const expired: PersistedMessage = { ...message, status: "expired" };
      this.messages.set(messageReference, expired);
      return { outcome: "not_revocable" };
    }

    const revoked: PersistedMessage = {
      ...message,
      status: "revoked",
      revokedAt: new Date(revokedAt),
    };
    this.messages.set(messageReference, revoked);
    return { outcome: "revoked", message: copyMessage(revoked) };
  }

  /** Test-only convenience; not part of the production repository contract. */
  async count(): Promise<number> {
    return this.messages.size;
  }
}

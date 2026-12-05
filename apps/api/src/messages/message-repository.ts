import type { MessageStatus } from "@kachima/core";

/**
 * Durable metadata for one message.
 *
 * This model deliberately excludes access codes, code verifiers,
 * protected unlock material, revocation credentials and authorization grants.
 */
export interface PersistedMessage {
  readonly id: string;
  readonly messageReference: string;
  readonly status: MessageStatus;
  readonly createdAt: Date;
  readonly expiresAt: Date | null;
  readonly firstAuthorizedAt: Date | null;
  readonly revokedAt: Date | null;
}

export interface NewMessageRecord {
  readonly messageReference: string;
  readonly createdAt: Date;
  readonly expiresAt: Date | null;
}

export type AuthorizationRegistrationResult =
  | {
      readonly outcome: "first_authorization";
      readonly message: PersistedMessage;
    }
  | {
      readonly outcome: "subsequent_authorization";
      readonly message: PersistedMessage;
    }
  | { readonly outcome: "not_found" }
  | { readonly outcome: "expired" }
  | { readonly outcome: "revoked" }
  | { readonly outcome: "not_authorizable" };

export type RevocationResult =
  | {
      readonly outcome: "revoked";
      readonly message: PersistedMessage;
    }
  | {
      readonly outcome: "already_revoked";
      readonly message: PersistedMessage;
    }
  | { readonly outcome: "not_found" }
  | { readonly outcome: "not_revocable" };

/**
 * Persistence boundary for message lifecycle metadata.
 *
 * Implementations must make lifecycle-changing methods atomic. They are
 * called only after the application service has validated the relevant
 * access proof. This repository never receives raw credentials or secrets.
 */
export interface MessageRepository {
  /** Insert a new active message; messageReference must be unique. */
  create(input: NewMessageRecord): Promise<PersistedMessage>;

  /** Return durable metadata, or null when the reference does not exist. */
  findByReference(
    messageReference: string,
  ): Promise<PersistedMessage | null>;

  /**
   * Atomically register an already-authenticated read authorization.
   *
   * The first successful authorization changes active -> consumed and sets
   * firstAuthorizedAt once. Later authorizations may be reported while the
   * lifecycle status remains consumed. Expiration and revocation always deny
   * authorization. Implementations must handle concurrent calls safely.
   */
  registerAuthorization(
    messageReference: string,
    authorizedAt: Date,
  ): Promise<AuthorizationRegistrationResult>;

  /**
   * Atomically revoke an eligible message after its revocation proof has
   * already been verified by the application service. Repeated revocation
   * is idempotent. The repository must never accept the raw proof itself.
   */
  revoke(
    messageReference: string,
    revokedAt: Date,
  ): Promise<RevocationResult>;
}

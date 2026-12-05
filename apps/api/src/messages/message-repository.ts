import type { MessageStatus } from "@kachima/core";

/** A message that has entered server-side persistence; drafts are not stored. */
export type PersistedMessageStatus = Exclude<MessageStatus, "draft">;

/**
 * Durable metadata for one message.
 *
 * This model deliberately excludes access codes, code verifiers,
 * protected unlock material, revocation credentials and authorization grants.
 */
export interface PersistedMessage {
  readonly id: string;
  readonly messageReference: string;
  readonly status: PersistedMessageStatus;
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
  | { readonly outcome: "first_authorization"; readonly message: PersistedMessage }
  | { readonly outcome: "subsequent_authorization"; readonly message: PersistedMessage }
  | { readonly outcome: "not_found" }
  | { readonly outcome: "expired" }
  | { readonly outcome: "revoked" }
  | { readonly outcome: "not_authorizable" };

export type RevocationResult =
  | { readonly outcome: "revoked"; readonly message: PersistedMessage }
  | { readonly outcome: "already_revoked"; readonly message: PersistedMessage }
  | { readonly outcome: "not_found" }
  | { readonly outcome: "not_revocable" };

/**
 * Persistence boundary for message lifecycle metadata.
 * Lifecycle-changing methods must be atomic. They are called only after the
 * application service validates the relevant proof; raw credentials never
 * cross this boundary.
 */
export interface MessageRepository {
  create(input: NewMessageRecord): Promise<PersistedMessage>;
  findByReference(messageReference: string): Promise<PersistedMessage | null>;

  /**
   * First authorization changes active -> consumed and sets firstAuthorizedAt
   * once. Later authorizations may be reported while status remains consumed.
   * Expiration and revocation always deny authorization.
   */
  registerAuthorization(
    messageReference: string,
    authorizedAt: Date,
  ): Promise<AuthorizationRegistrationResult>;

  /** Revoke an active message after proof verification; repeated revoke is idempotent. */
  revoke(messageReference: string, revokedAt: Date): Promise<RevocationResult>;
}

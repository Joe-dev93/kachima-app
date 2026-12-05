import type {
  AuthorizationRegistrationResult,
  MessageRepository,
  NewMessageRecord,
  PersistedMessage,
  RevocationResult,
} from "./message-repository.js";

/**
 * Coordinates lifecycle operations after the security layer has completed
 * its proof checks. This class intentionally does not implement API request
 * handling, credential verification, idempotency or grant delivery.
 */
export class MessageLifecycleService {
  constructor(
    private readonly repository: MessageRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  createActiveMessageMetadata(
    input: Omit<NewMessageRecord, "createdAt">,
  ): Promise<PersistedMessage> {
    // Creation time is always assigned by the server clock, never by the caller.
    return this.repository.create({
      ...input,
      createdAt: this.now(),
    });
  }

  /**
   * Call only after the access proof has been successfully verified.
   * The repository is responsible for atomic lifecycle transition handling.
   */
  registerVerifiedAuthorization(
    messageReference: string,
  ): Promise<AuthorizationRegistrationResult> {
    return this.repository.registerAuthorization(messageReference, this.now());
  }

  /**
   * Call only after the revocation proof has been successfully verified.
   * The repository is responsible for idempotent and atomic revocation.
   */
  revokeVerifiedMessage(
    messageReference: string,
  ): Promise<RevocationResult> {
    return this.repository.revoke(messageReference, this.now());
  }
}

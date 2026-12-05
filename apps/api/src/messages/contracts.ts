export interface CreateMessageRequest {
  readonly clientRequestId: string;
  readonly accessCode: string;
  readonly protectedUnlockMaterial: string;
  readonly expiresAt?: string | null;
}

export interface CreateMessageResponse {
  readonly messageReference: string;
  readonly status: "active";
  readonly createdAt: string;
  readonly expiresAt: string | null;
  readonly revocationCredential?: string;
}

export interface AuthorizeMessageRequest {
  readonly readRequestId: string;
  readonly accessCode: string;
  readonly challengeResponse?: string | null;
}

export interface AuthorizeMessageResponse {
  readonly authorizationGrant: string;
  readonly grantExpiresAt: string;
  readonly accessState: "first_authorization" | "subsequent_authorization";
}

export interface RevokeMessageRequest {
  readonly revocationCredential: string;
}

export interface RevokeMessageResponse {
  readonly messageReference: string;
  readonly status: "revoked";
  readonly revokedAt: string;
}

/**
 * Application boundary only. Implementations must enforce the security rules
 * documented in docs/api-contrats-v1.md; this interface contains no storage
 * or cryptographic implementation.
 */
export interface MessageApiServices {
  createMessage(
    input: CreateMessageRequest,
  ): Promise<CreateMessageResponse>;

  authorizeMessageRead(
    messageReference: string,
    input: AuthorizeMessageRequest,
  ): Promise<AuthorizeMessageResponse>;

  revokeMessage(
    messageReference: string,
    input: RevokeMessageRequest,
  ): Promise<RevokeMessageResponse>;
}

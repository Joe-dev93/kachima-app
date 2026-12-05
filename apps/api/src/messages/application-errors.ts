/**
 * Safe, transport-independent failures raised by the message application layer.
 *
 * The code intentionally groups sensitive authorization failures. Callers must
 * not reveal whether a message reference exists or which proof check failed.
 */
export type MessageApplicationErrorCode =
  | "ACCESS_DENIED"
  | "CONFLICT"
  | "RATE_LIMITED";

export class MessageApplicationError extends Error {
  constructor(readonly code: MessageApplicationErrorCode) {
    super(code);
    this.name = "MessageApplicationError";
  }
}

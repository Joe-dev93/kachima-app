import type { MessageStatus } from "./message.js";

/**
 * Context required to validate time-based expiration.
 * Both values must be valid ISO date-time strings.
 */
export interface MessageTransitionContext {
  readonly expiresAt?: string;
  readonly now?: string;
}

/**
 * Returns whether a message status transition is allowed by the V1 lifecycle.
 *
 * Expiration is deliberately explicit and deterministic: callers must provide
 * both expiresAt and now, and expiration is reached when expiresAt <= now.
 * This function does not authorize reads or manage subsequent read sessions.
 */
export function canTransitionMessageStatus(
  from: MessageStatus,
  to: MessageStatus,
  context: MessageTransitionContext = {},
): boolean {
  if (from === "draft" && to === "active") return true;
  if (from !== "active") return false;

  if (to === "consumed" || to === "revoked") return true;

  if (to === "expired") {
    if (!context.expiresAt || !context.now) return false;

    const expiresAt = Date.parse(context.expiresAt);
    const now = Date.parse(context.now);

    return Number.isFinite(expiresAt) && Number.isFinite(now) && expiresAt <= now;
  }

  return false;
}

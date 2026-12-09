/**
 * Shared domain contracts for KACHIMA.
 *
 * These types describe the product vocabulary only. They do not define
 * cryptographic formats, server authorization, or lifecycle transitions.
 */

export const MESSAGE_TEXT_MAX_CODE_POINTS = 500;
export const ACCESS_CODE_LENGTH = 4;
export const MESSAGE_DISPLAY_DURATION_SECONDS = 15;
export const ACCESS_CODE_DISPLAY_DURATION_SECONDS = 5;

/**
 * Product-level states. The permitted transitions and their enforcement
 * must be specified separately before implementing the API.
 */
export type MessageStatus =
  | "draft"
  | "active"
  | "consumed"
  | "expired"
  | "revoked";

/** An opaque identifier; its generation and wire format remain to be specified. */
export type MessageReference = string;

/** A four-character ASCII numeric code, not an encryption key. */
export type AccessCode = string;

export interface SecretMessage {
  readonly text: string;
}

export interface MessageMetadata {
  readonly reference: MessageReference;
  readonly status: MessageStatus;
  readonly expiresAt?: string;
}

export type MessageTextValidation =
  | { readonly valid: true; readonly value: string; readonly codePoints: number }
  | {
      readonly valid: false;
      readonly reason: "empty" | "too-long";
      readonly codePoints: number;
      readonly maximum: number;
    };

/**
 * Counts Unicode code points (not UTF-16 code units).
 * The input is returned unchanged; this function does not normalize text.
 */
export function validateMessageText(value: string): MessageTextValidation {
  const codePoints = Array.from(value).length;

  if (value.trim().length === 0) {
    return {
      valid: false,
      reason: "empty",
      codePoints,
      maximum: MESSAGE_TEXT_MAX_CODE_POINTS,
    };
  }

  if (codePoints > MESSAGE_TEXT_MAX_CODE_POINTS) {
    return {
      valid: false,
      reason: "too-long",
      codePoints,
      maximum: MESSAGE_TEXT_MAX_CODE_POINTS,
    };
  }

  return { valid: true, value, codePoints };
}

/** Checks the user-facing format only; this does not verify or authorize a code. */
export function isAccessCodeFormat(value: string): value is AccessCode {
  return /^[0-9]{4}$/.test(value);
}


/**
 * Truncates draft text by Unicode code point, never splitting a surrogate pair.
 * This is a UI input helper; validation remains a separate operation.
 */
export function truncateMessageText(value: string): string {
  return Array.from(value).slice(0, MESSAGE_TEXT_MAX_CODE_POINTS).join("");
}

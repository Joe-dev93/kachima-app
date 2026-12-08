import test from "node:test";
import assert from "node:assert/strict";

import {
  ACCESS_CODE_LENGTH,
  MESSAGE_TEXT_MAX_CODE_POINTS,
  isAccessCodeFormat,
  truncateMessageText,
  validateMessageText,
} from "../src/message.js";

test("accepts non-empty text at the 500-code-point limit", () => {
  const result = validateMessageText("a".repeat(MESSAGE_TEXT_MAX_CODE_POINTS));
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.codePoints, 500);
    assert.equal(result.value.length, 500);
  }
});

test("rejects text above the 500-code-point limit", () => {
  assert.deepEqual(validateMessageText("a".repeat(501)), {
    valid: false,
    reason: "too-long",
    codePoints: 501,
    maximum: 500,
  });
});

test("counts Unicode code points, including emoji, rather than UTF-16 code units", () => {
  const text = "😀".repeat(500);
  const result = validateMessageText(text);
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.codePoints, 500);
    assert.equal(result.value, text);
  }
  assert.equal(validateMessageText("😀".repeat(501)).valid, false);
});

test("accepts accented text without changing its content", () => {
  const text = "Éléphant à Noël";
  const result = validateMessageText(text);
  assert.equal(result.valid, true);
  if (result.valid) assert.equal(result.value, text);
});

test("rejects empty and whitespace-only text", () => {
  for (const value of ["", " ", "   ", "\t\n", "\u00a0"]) {
    const result = validateMessageText(value);
    assert.equal(result.valid, false, JSON.stringify(value));
    if (!result.valid) assert.equal(result.reason, "empty");
  }
});

test("accepts exactly four ASCII digits as an access-code format", () => {
  assert.equal(ACCESS_CODE_LENGTH, 4);
  for (const value of ["0000", "1234", "9999"]) {
    assert.equal(isAccessCodeFormat(value), true, value);
  }
});

test("rejects malformed access-code formats", () => {
  for (const value of ["", "123", "12345", "12 4", "12a4", "-123", "１２３４"]) {
    assert.equal(isAccessCodeFormat(value), false, value);
  }
});

test("truncates draft text at 500 Unicode code points without splitting emoji", () => {
  const input = "😀".repeat(501);
  const truncated = truncateMessageText(input);

  assert.equal(Array.from(truncated).length, MESSAGE_TEXT_MAX_CODE_POINTS);
  assert.equal(truncated, "😀".repeat(500));
  assert.equal(validateMessageText(truncated).valid, true);
});

test("keeps shorter draft text unchanged", () => {
  const input = "Été 🌞";
  assert.equal(truncateMessageText(input), input);
});

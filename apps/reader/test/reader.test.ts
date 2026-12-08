import assert from "node:assert/strict";
import test from "node:test";
import {
  getMessageReference,
  READER_IMAGE_MAX_BYTES,
  validateReaderImage,
} from "../src/lib/reader";

test("extrait une référence depuis la route destinataire", () => {
  assert.equal(getMessageReference("/read/abc"), "abc");
  assert.equal(getMessageReference("/read/abc/"), "abc");
});

test("décode une référence encodée sans accepter de séparateur", () => {
  assert.equal(getMessageReference("/read/a%20b"), "a b");
  assert.equal(getMessageReference("/read/a%2Fb"), undefined);
  assert.equal(getMessageReference("/read/a%5Cb"), undefined);
});

test("refuse les routes mal formées et les références invalides", () => {
  assert.equal(getMessageReference("/"), undefined);
  assert.equal(getMessageReference("/read/"), undefined);
  assert.equal(getMessageReference("/read//abc"), undefined);
  assert.equal(getMessageReference("/read/abc/extra"), undefined);
  assert.equal(getMessageReference("/read/%E0%A4%A"), undefined);
  assert.equal(getMessageReference("/read/" + "a".repeat(257)), undefined);
  assert.equal(getMessageReference("/read/%00"), undefined);
});

test("accepte les formats autorisés jusqu’à la limite de 15 Mo", () => {
  assert.deepEqual(validateReaderImage({ type: "image/jpeg", size: 2 }), { valid: true });
  assert.deepEqual(validateReaderImage({ type: "image/png", size: READER_IMAGE_MAX_BYTES }), { valid: true });
  assert.deepEqual(validateReaderImage({ type: "IMAGE/WEBP", size: 1 }), { valid: true });
});

test("refuse une absence, un format non pris en charge ou une taille invalide", () => {
  assert.deepEqual(validateReaderImage(undefined), { valid: false, reason: "missing" });
  assert.deepEqual(validateReaderImage({ type: "image/gif", size: 2 }), { valid: false, reason: "unsupported-type" });
  for (const size of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(validateReaderImage({ type: "image/jpeg", size }), { valid: false, reason: "too-large" });
  }
  assert.deepEqual(validateReaderImage({ type: "image/jpeg", size: READER_IMAGE_MAX_BYTES + 1 }), { valid: false, reason: "too-large" });
});
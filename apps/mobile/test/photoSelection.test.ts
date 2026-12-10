import assert from "node:assert/strict";
import test from "node:test";
import {
  hasValidPhotoSignature,
  MAX_PHOTO_BYTES,
  validatePhotoAsset,
  validatePhotoDimensions,
} from "../src/services/photoSelection";

test("accepts supported image MIME types and the 15 MB boundary", () => {
  assert.equal(validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: 1 }).extension, "jpg");
  assert.equal(validatePhotoAsset({ mimeType: "image/png", sizeBytes: MAX_PHOTO_BYTES }).extension, "png");
  assert.equal(validatePhotoAsset({ mimeType: "image/webp", sizeBytes: 12 }).extension, "webp");
});

test("rejects missing, unsupported and invalid file sizes", () => {
  assert.throws(() => validatePhotoAsset({ sizeBytes: 1 }));
  assert.throws(() => validatePhotoAsset({ mimeType: "image/gif", sizeBytes: 1 }));
  assert.throws(() => validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: 0 }));
  assert.throws(() => validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: Number.NaN }));
  assert.throws(() => validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: MAX_PHOTO_BYTES + 1 }));
});

test("checks JPEG, PNG and WebP file signatures", () => {
  assert.equal(
    hasValidPhotoSignature("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0x00])),
    true,
  );
  assert.equal(
    hasValidPhotoSignature("image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    true,
  );
  assert.equal(
    hasValidPhotoSignature("image/webp", new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])),
    true,
  );
});

test("rejects content whose signature does not match the declared MIME type", () => {
  const html = new TextEncoder().encode("<html>not an image</html>");
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0x00]);
  assert.equal(hasValidPhotoSignature("image/png", html), false);
  assert.equal(hasValidPhotoSignature("image/png", jpeg), false);
  assert.equal(hasValidPhotoSignature("image/jpeg", new Uint8Array([0xff, 0xd8])), false);
  assert.equal(hasValidPhotoSignature("image/webp", new Uint8Array([0x52, 0x49, 0x46, 0x46])), false);
});

test("accepts image dimensions within the native decoding budget", () => {
  assert.doesNotThrow(() => validatePhotoDimensions(4000, 6000));
  assert.doesNotThrow(() => validatePhotoDimensions(12000, 2000));
});

test("rejects invalid or oversized image dimensions before native decoding", () => {
  assert.throws(() => validatePhotoDimensions(0, 100));
  assert.throws(() => validatePhotoDimensions(-1, 100));
  assert.throws(() => validatePhotoDimensions(1.5, 100));
  assert.throws(() => validatePhotoDimensions(Number.NaN, 100));
  assert.throws(() => validatePhotoDimensions(12001, 1));
  assert.throws(() => validatePhotoDimensions(6000, 5000));
});

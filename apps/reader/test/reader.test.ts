import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  getMessageReference,
  getRemainingPreviewSeconds,
  READER_IMAGE_MAX_BYTES,
  READER_LOCAL_PREVIEW_DURATION_MS,
  validateReaderImage,
  validateReaderImageContent,
  validateReaderImageDecoded,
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

test("vérifie la signature réelle JPEG, PNG et WebP", async () => {
  const fixtures = [
    { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff, 0x00] },
    { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    { type: "image/webp", bytes: [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50] },
  ];

  for (const fixture of fixtures) {
    const file = new File([new Uint8Array(fixture.bytes)], "photo", { type: fixture.type });
    assert.deepEqual(await validateReaderImageContent(file), { valid: true });
  }
});

test("refuse un fichier dont le contenu ne correspond pas au MIME déclaré", async () => {
  const htmlDisguisedAsPng = new File(["<html>not an image</html>"], "photo.png", {
    type: "image/png",
  });
  const jpegWithPngMime = new File(
    [new Uint8Array([0xff, 0xd8, 0xff, 0x00])],
    "photo.png",
    { type: "image/png" },
  );

  assert.deepEqual(await validateReaderImageContent(htmlDisguisedAsPng), {
    valid: false,
    reason: "invalid-content",
  });
  assert.deepEqual(await validateReaderImageContent(jpegWithPngMime), {
    valid: false,
    reason: "invalid-content",
  });
});

test("ne lit pas le contenu si les métadonnées sont déjà invalides", async () => {
  const unsupported = new File(["content"], "photo.gif", { type: "image/gif" });
  assert.deepEqual(await validateReaderImageContent(unsupported), {
    valid: false,
    reason: "unsupported-type",
  });
});


test("le compte à rebours de l’aperçu local dure exactement 15 secondes", () => {
  const endsAt = READER_LOCAL_PREVIEW_DURATION_MS;

  assert.equal(endsAt, 15_000);
  assert.equal(getRemainingPreviewSeconds(endsAt, 0), 15);
  assert.equal(getRemainingPreviewSeconds(endsAt, 1_001), 14);
  assert.equal(getRemainingPreviewSeconds(endsAt, 14_001), 1);
  assert.equal(getRemainingPreviewSeconds(endsAt, 15_000), 0);
  assert.equal(getRemainingPreviewSeconds(Number.NaN, 0), 0);
});

test("le lecteur masque l’aperçu à la fin et précise les limites de la simulation", async () => {
  const source = await readFile("src/ReaderApp.tsx", "utf8");

  assert.match(source, /Afficher l’aperçu pendant 15 secondes/);
  assert.match(source, /getRemainingPreviewSeconds/);
  assert.match(source, /setImage\(undefined\)/);
  assert.match(source, /URL\.revokeObjectURL/);
  assert.match(source, /ne garantit pas l’effacement de la mémoire/);
});


test("retire l’ancienne image dès le début d’une nouvelle validation", async () => {
  const source = await readFile("src/ReaderApp.tsx", "utf8");
  const handler = source.slice(
    source.indexOf("async function handleChooseImage"),
    source.indexOf("function handleStartTimedPreview"),
  );
  const clearIndex = handler.indexOf("setImage(undefined)");
  const validationIndex = handler.indexOf("await validateReaderImageDecoded(");

  assert.notEqual(clearIndex, -1);
  assert.notEqual(validationIndex, -1);
  assert.ok(clearIndex < validationIndex);
});

test("rejette une image tronquée après une tentative réelle de décodage", async () => {
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "truncated.png",
    { type: "image/png" },
  );
  let decodeCalled = false;

  const result = await validateReaderImageDecoded(file, async () => {
    decodeCalled = true;
    throw new Error("decoder rejected truncated image");
  });

  assert.equal(decodeCalled, true);
  assert.deepEqual(result, { valid: false, reason: "invalid-content" });
});

test("libère la ressource décodée après validation", async () => {
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "valid.png",
    { type: "image/png" },
  );
  let closed = false;

  const result = await validateReaderImageDecoded(file, async () => ({
    width: 1920,
    height: 1080,
    close: () => { closed = true; },
  }));

  assert.deepEqual(result, { valid: true });
  assert.equal(closed, true);
});

test("refuse les images décodées dont les dimensions dépassent les limites", async () => {
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "oversized.png",
    { type: "image/png" },
  );
  let closed = false;

  const result = await validateReaderImageDecoded(file, async () => ({
    width: 12_001,
    height: 1,
    close: () => { closed = true; },
  }));

  assert.deepEqual(result, { valid: false, reason: "dimensions-too-large" });
  assert.equal(closed, true);
});

test("accepte une image décodée juste sous la limite de pixels", async () => {
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "large.png",
    { type: "image/png" },
  );

  const result = await validateReaderImageDecoded(file, async () => ({
    width: 6_000,
    height: 4_000,
    close: () => undefined,
  }));

  assert.deepEqual(result, { valid: true });
});

test("ne tente pas de décoder un fichier dont la signature est invalide", async () => {
  const file = new File(["not an image"], "invalid.png", { type: "image/png" });
  let decodeCalled = false;

  const result = await validateReaderImageDecoded(file, async () => {
    decodeCalled = true;
    return { width: 1, height: 1 };
  });

  assert.equal(decodeCalled, false);
  assert.deepEqual(result, { valid: false, reason: "invalid-content" });
});


test("refuse les images dont la surface dépasse 24 mégapixels même si chaque côté est inférieur à 12 000 pixels", async () => {
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "too-many-pixels.png",
    { type: "image/png" },
  );
  let closed = false;

  const result = await validateReaderImageDecoded(file, async () => ({
    width: 5_000,
    height: 5_000,
    close: () => { closed = true; },
  }));

  assert.deepEqual(result, { valid: false, reason: "dimensions-too-large" });
  assert.equal(closed, true);
});

test("accepte les dimensions maximales autorisées lorsque la surface reste à 24 mégapixels", async () => {
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "maximum-supported.png",
    { type: "image/png" },
  );

  const result = await validateReaderImageDecoded(file, async () => ({
    width: 12_000,
    height: 2_000,
    close: () => undefined,
  }));

  assert.deepEqual(result, { valid: true });
});

test("refuse les dimensions décodées nulles, non finies ou non sûres", async () => {
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "invalid-dimensions.png",
    { type: "image/png" },
  );

  for (const [width, height] of [
    [0, 1],
    [1, 0],
    [Number.NaN, 1],
    [1, Number.POSITIVE_INFINITY],
    [Number.MAX_SAFE_INTEGER + 1, 1],
  ]) {
    const result = await validateReaderImageDecoded(file, async () => ({
      width,
      height,
    }));
    assert.deepEqual(result, {
      valid: false,
      reason: "dimensions-too-large",
    });
  }
});

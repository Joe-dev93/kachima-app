export const READER_IMAGE_MAX_BYTES = 15 * 1024 * 1024;
export const READER_LOCAL_PREVIEW_DURATION_MS = 15_000;
export const READER_IMAGE_MAX_PIXELS = 24_000_000;
export const READER_IMAGE_MAX_DIMENSION = 12_000;

export function getRemainingPreviewSeconds(endsAt: number, now: number): number {
  if (!Number.isFinite(endsAt) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type ImageValidation =
  | { valid: true }
  | {
      valid: false;
      reason: "missing" | "unsupported-type" | "too-large" | "invalid-content" | "dimensions-too-large";
    };

export type DecodedImageResource = {
  width: number;
  height: number;
  close?: () => void;
};
export type ImageDecoder = (file: Blob) => Promise<DecodedImageResource>;

export function validateDecodedImageDimensions(width: number, height: number): boolean {
  return (
    Number.isSafeInteger(width) &&
    Number.isSafeInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= READER_IMAGE_MAX_DIMENSION &&
    height <= READER_IMAGE_MAX_DIMENSION &&
    width * height <= READER_IMAGE_MAX_PIXELS
  );
}

/**
 * Extracts one opaque reference from the exact /read/:reference route.
 * A reference identifies a message; it does not authorize access to it.
 */
export function getMessageReference(path: string): string | undefined {
  const match = /^\\/read\\/([^/]+)\\/?$/.exec(path);
  if (!match) return undefined;

  try {
    const reference = decodeURIComponent(match[1]);
    if (
      !reference ||
      reference.length > 256 ||
      /[\\\\/\\u0000-\\u001f\\u007f]/.test(reference)
    ) {
      return undefined;
    }

    return reference;
  } catch {
    return undefined;
  }
}

export function validateReaderImage(
  file: Pick<File, "type" | "size"> | undefined,
): ImageValidation {
  if (!file) return { valid: false, reason: "missing" };

  if (!SUPPORTED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    return { valid: false, reason: "unsupported-type" };
  }

  if (
    !Number.isFinite(file.size) ||
    file.size <= 0 ||
    file.size > READER_IMAGE_MAX_BYTES
  ) {
    return { valid: false, reason: "too-large" };
  }

  return { valid: true };
}

/**
 * Checks the file signature as well as its browser-reported MIME type.
 * MIME metadata alone is user-controlled and is not proof of image content.
 */
export async function validateReaderImageContent(
  file: Pick<File, "type" | "size" | "slice"> | undefined,
): Promise<ImageValidation> {
  const metadataValidation = validateReaderImage(file);
  if (!metadataValidation.valid || !file) return metadataValidation;

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isJpeg =
    file.type.toLowerCase() === "image/jpeg" &&
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
  const isPng =
    file.type.toLowerCase() === "image/png" &&
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isWebp =
    file.type.toLowerCase() === "image/webp" &&
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  return isJpeg || isPng || isWebp
    ? { valid: true }
    : { valid: false, reason: "invalid-content" };
}

/**
 * Performs a real browser image decode after metadata and signature checks.
 * The decoder is injected so the validation logic remains testable in Node.
 * Decoded resources are always released, including when dimensions are rejected.
 */
export async function validateReaderImageDecoded(
  file: File | undefined,
  decodeImage: ImageDecoder,
): Promise<ImageValidation> {
  const signatureValidation = await validateReaderImageContent(file);
  if (!signatureValidation.valid || !file) return signatureValidation;

  let decoded: DecodedImageResource | undefined;
  try {
    decoded = await decodeImage(file);
    return validateDecodedImageDimensions(decoded.width, decoded.height)
      ? { valid: true }
      : { valid: false, reason: "dimensions-too-large" };
  } catch {
    return { valid: false, reason: "invalid-content" };
  } finally {
    decoded?.close?.();
  }
}

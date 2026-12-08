export const READER_IMAGE_MAX_BYTES = 15 * 1024 * 1024;

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type ImageValidation =
  | { valid: true }
  | { valid: false; reason: "missing" | "unsupported-type" | "too-large" };

/**
 * Extracts one opaque reference from the exact /read/:reference route.
 * A reference identifies a message; it does not authorize access to it.
 */
export function getMessageReference(path: string): string | undefined {
  const match = /^\/read\/([^/]+)\/?$/.exec(path);
  if (!match) return undefined;

  try {
    const reference = decodeURIComponent(match[1]);
    if (
      !reference ||
      reference.length > 256 ||
      /[\\/\u0000-\u001f\u007f]/.test(reference)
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

  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > READER_IMAGE_MAX_BYTES) {
    return { valid: false, reason: "too-large" };
  }

  return { valid: true };
}
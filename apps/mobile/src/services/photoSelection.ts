export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

const SUPPORTED_IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type SupportedImageMimeType = keyof typeof SUPPORTED_IMAGE_TYPES;

export type ValidatedPhoto = {
  mimeType: SupportedImageMimeType;
  extension: (typeof SUPPORTED_IMAGE_TYPES)[SupportedImageMimeType];
  sizeBytes: number;
};

export function validatePhotoAsset(input: {
  mimeType?: string | null;
  sizeBytes?: number | null;
}): ValidatedPhoto {
  const mimeType = input.mimeType;

  if (!mimeType || !Object.hasOwn(SUPPORTED_IMAGE_TYPES, mimeType)) {
    throw new Error("Format non pris en charge. Choisissez une image JPEG, PNG ou WebP.");
  }

  const sizeBytes = input.sizeBytes;

  if (
    typeof sizeBytes !== "number" ||
    !Number.isFinite(sizeBytes) ||
    sizeBytes <= 0
  ) {
    throw new Error("Impossible de déterminer la taille de cette photo.");
  }

  if (sizeBytes > MAX_PHOTO_BYTES) {
    throw new Error("La photo dépasse la limite de 15 Mo.");
  }

  return {
    mimeType: mimeType as SupportedImageMimeType,
    extension: SUPPORTED_IMAGE_TYPES[mimeType as SupportedImageMimeType],
    sizeBytes,
  };
}

/**
 * Checks the first bytes of a selected local file against its declared MIME type.
 * This is a format sanity check, not a complete image decoder or a security boundary.
 */
export function hasValidPhotoSignature(
  mimeType: SupportedImageMimeType,
  bytes: Uint8Array,
): boolean {
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a;
  }

  return bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
}


// Keep native decoding within a bounded memory budget before asking Android
// to load the image. 24 megapixels is approximately 96 MB at 4 bytes/pixel.
export const MAX_PHOTO_PIXELS = 24_000_000;
export const MAX_PHOTO_DIMENSION = 12_000;

export function validatePhotoDimensions(width: number, height: number): void {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_PHOTO_DIMENSION ||
    height > MAX_PHOTO_DIMENSION ||
    width * height > MAX_PHOTO_PIXELS
  ) {
    throw new Error("Les dimensions de cette image ne sont pas prises en charge.");
  }
}

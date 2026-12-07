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

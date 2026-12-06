import Share from "react-native-share";

export type ShareMessageInput = {
  imageUri: string;
  readerUrl: string;
  mimeType: string;
};

const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/**
 * Opens the native share sheet with the prepared image as an attachment
 * and the reader URL as accompanying text. Sensitive values are never logged.
 */
export async function shareMessage({
  imageUri,
  readerUrl,
  mimeType,
}: ShareMessageInput): Promise<void> {
  if (!imageUri.startsWith("file://")) {
    throw new Error("La photo doit être fournie sous forme de fichier local.");
  }

  let parsedReaderUrl: URL;
  try {
    parsedReaderUrl = new URL(readerUrl);
  } catch {
    throw new Error("Le lien du lecteur KACHIMA est invalide.");
  }

  if (parsedReaderUrl.protocol !== "https:") {
    throw new Error("Le lecteur KACHIMA doit utiliser une adresse HTTPS.");
  }

  if (!IMAGE_MIME_TYPES.has(mimeType)) {
    throw new Error("Le format de la photo n’est pas pris en charge.");
  }

  await Share.open({
    title: "Partager un message KACHIMA",
    message: `Ouvrir le lecteur KACHIMA : ${parsedReaderUrl.toString()}`,
    url: imageUri,
    type: mimeType,
    failOnCancel: false,
  });
}

import React from "react";
import { Alert } from "react-native";
import { MessageReadyScreen } from "../screens/MessageReadyScreen";
import { shareMessage } from "../services/shareMessage";

export type MessageReadyContainerProps = {
  imageUri?: string;
  readerUrl?: string;
  mimeType?: string;
  onGoHome?: () => void;
};

/**
 * Connects the ready screen to native sharing once the preparation pipeline
 * supplies a local image, its MIME type, and the public HTTPS reader URL.
 * It deliberately keeps sharing disabled until all three values exist.
 */
export function MessageReadyContainer({
  imageUri,
  readerUrl,
  mimeType,
  onGoHome,
}: MessageReadyContainerProps) {
  const canShare = Boolean(imageUri && readerUrl && mimeType);

  const handleShare = async () => {
    if (!imageUri || !readerUrl || !mimeType) return;

    try {
      await shareMessage({ imageUri, readerUrl, mimeType });
    } catch {
      // Do not expose native error details: they may contain local file paths.
      Alert.alert(
        "Partage impossible",
        "KACHIMA n’a pas pu ouvrir le partage. Vérifiez que la photo est disponible, puis réessayez.",
      );
    }
  };

  return (
    <MessageReadyScreen
      imageUri={imageUri}
      readerUrl={readerUrl}
      onShare={canShare ? handleShare : undefined}
      onGoHome={onGoHome}
    />
  );
}

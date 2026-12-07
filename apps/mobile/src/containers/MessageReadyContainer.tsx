import React from "react";
import { Alert } from "react-native";
import { MessageReadyScreen } from "../screens/MessageReadyScreen";
import { shareMessage } from "../services/shareMessage";

export type MessageReadyContainerProps = {
  imageUri?: string;
  mimeType?: string;
  messageText: string;
  onMessageTextChange: (value: string) => void;
  selectionError?: string;
  isSelectingPhoto?: boolean;
  onSelectPhoto: () => void;
  onRemovePhoto: () => void;
};

export function MessageReadyContainer({
  imageUri,
  mimeType,
  messageText,
  onMessageTextChange,
  selectionError,
  isSelectingPhoto = false,
  onSelectPhoto,
  onRemovePhoto,
}: MessageReadyContainerProps) {
  // Sharing remains disabled until a real reader URL is supplied by the
  // separately implemented web-reader flow.
  const readerUrl: string | undefined = undefined;
  const canShare = Boolean(imageUri && readerUrl && mimeType);

  const handleShare = async () => {
    if (!imageUri || !readerUrl || !mimeType) return;

    try {
      await shareMessage({ imageUri, readerUrl, mimeType });
    } catch {
      Alert.alert(
        "Partage impossible",
        "KACHIMA n’a pas pu ouvrir le partage. Vérifiez que la photo est disponible, puis réessayez.",
      );
    }
  };

  return (
    <MessageReadyScreen
      imageUri={imageUri}
      messageText={messageText}
      onMessageTextChange={onMessageTextChange}
      selectionError={selectionError}
      isSelectingPhoto={isSelectingPhoto}
      onSelectPhoto={onSelectPhoto}
      onRemovePhoto={onRemovePhoto}
      onShare={canShare ? handleShare : undefined}
    />
  );
}

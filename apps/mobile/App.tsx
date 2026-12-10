import React, { useEffect, useRef, useState } from "react";
import { Image, SafeAreaView, StatusBar, StyleSheet } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File, FileMode, Paths } from "expo-file-system";
import { MessageReadyContainer } from "./src/containers/MessageReadyContainer";
import {
  hasValidPhotoSignature,
  validatePhotoAsset,
  validatePhotoDimensions,
} from "./src/services/photoSelection";
import { createSelectionRequestTracker } from "./src/services/selectionRequest";

type SelectedPhoto = {
  uri: string;
  mimeType: string;
  sizeBytes: number;
};

export default function App() {
  const [photo, setPhoto] = useState<SelectedPhoto | undefined>();
  const [messageText, setMessageText] = useState("");
  const [selectionError, setSelectionError] = useState<string | undefined>();
  const [isSelectingPhoto, setIsSelectingPhoto] = useState(false);
  const selectionRequestRef = useRef(createSelectionRequestTracker());
  const selectingRef = useRef(false);

  useEffect(() => {
    const uri = photo?.uri;
    return () => {
      if (!uri) return;
      try {
        const temporaryFile = new File(uri);
        if (temporaryFile.exists) temporaryFile.delete();
      } catch {
        // Cache cleanup is best-effort; the OS may also purge cache files.
      }
    };
  }, [photo?.uri]);

  useEffect(() => {
    return () => selectionRequestRef.current.cancel();
  }, []);

  const handleSelectPhoto = async () => {
    if (selectingRef.current) return;

    selectingRef.current = true;
    const requestId = selectionRequestRef.current.begin();
    setIsSelectingPhoto(true);
    setSelectionError(undefined);
    let destination: File | undefined;

    const removePartialCopy = () => {
      try {
        if (destination?.exists) destination.delete();
      } catch {
        // Do not expose local file paths or native filesystem errors.
      }
    };

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!selectionRequestRef.current.isCurrent(requestId)) return;

      if (!permission.granted) {
        setSelectionError(
          "L’accès à la photothèque est nécessaire pour choisir une photo.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        allowsMultipleSelection: false,
        quality: 1,
        exif: false,
        base64: false,
      });
      if (!selectionRequestRef.current.isCurrent(requestId)) return;

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const sourceFile = new File(asset.uri);

      if (!sourceFile.exists) {
        throw new Error("Le fichier sélectionné n’est plus disponible.");
      }

      const validated = validatePhotoAsset({
        mimeType: asset.mimeType,
        sizeBytes: asset.fileSize ?? sourceFile.size,
      });

      // Reject extreme dimensions from picker metadata before native decoding.
      validatePhotoDimensions(asset.width, asset.height);

      // Read only the header, not the complete photo, before accepting it.
      const headerHandle = sourceFile.open(FileMode.ReadOnly);
      let header: Uint8Array;
      try {
        header = await headerHandle.readBytes(12);
      } finally {
        headerHandle.close();
      }

      if (!selectionRequestRef.current.isCurrent(requestId)) return;

      if (!hasValidPhotoSignature(validated.mimeType, header)) {
        setSelectionError(
          "Le contenu du fichier ne correspond pas à une image JPEG, PNG ou WebP valide.",
        );
        return;
      }

      destination = new File(
        Paths.cache,
        "kachima-photo-" + Date.now() + "." + validated.extension,
      );

      await sourceFile.copy(destination);

      if (!selectionRequestRef.current.isCurrent(requestId)) {
        removePartialCopy();
        return;
      }

      if (!destination.exists || !destination.uri.startsWith("file://")) {
        throw new Error("La copie locale de la photo a échoué.");
      }

      // Ask the platform image loader to parse the copied file before preview.
      // A failure rejects truncated or otherwise undecodable image content.
      await new Promise<void>((resolve, reject) => {
        Image.getSize(
          destination!.uri,
          (width, height) => {
            try {
              validatePhotoDimensions(width, height);
              resolve();
            } catch (error) {
              reject(error);
            }
          },
          reject,
        );
      });

      if (!selectionRequestRef.current.isCurrent(requestId)) {
        removePartialCopy();
        return;
      }

      setPhoto({
        uri: destination.uri,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
      });
    } catch {
      removePartialCopy();
      if (selectionRequestRef.current.isCurrent(requestId)) {
        setSelectionError(
          "Impossible de sélectionner ou de copier cette photo. Choisissez une autre image et réessayez.",
        );
      }
    } finally {
      if (selectionRequestRef.current.isCurrent(requestId)) {
        selectingRef.current = false;
        setIsSelectingPhoto(false);
      }
    }
  };

  const handleRemovePhoto = () => {
    selectionRequestRef.current.cancel();
    selectingRef.current = false;
    setIsSelectingPhoto(false);

    if (photo) {
      try {
        const temporaryFile = new File(photo.uri);
        if (temporaryFile.exists) temporaryFile.delete();
        setSelectionError(undefined);
      } catch {
        setSelectionError(
          "La suppression de la copie temporaire n’a pas pu être confirmée.",
        );
      }
    }
    setPhoto(undefined);
    setMessageText("");
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      <MessageReadyContainer
        imageUri={photo?.uri}
        mimeType={photo?.mimeType}
        messageText={messageText}
        onMessageTextChange={setMessageText}
        selectionError={selectionError}
        isSelectingPhoto={isSelectingPhoto}
        onSelectPhoto={handleSelectPhoto}
        onRemovePhoto={handleRemovePhoto}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#020b18" },
});

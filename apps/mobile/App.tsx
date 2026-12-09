import React, { useEffect, useState } from "react";
import { SafeAreaView, StatusBar, StyleSheet } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import { MessageReadyContainer } from "./src/containers/MessageReadyContainer";
import { validatePhotoAsset } from "./src/services/photoSelection";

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

  const handleSelectPhoto = async () => {
    if (isSelectingPhoto) return;

    setIsSelectingPhoto(true);
    setSelectionError(undefined);
    let destination: File | undefined;

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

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

      destination = new File(
        Paths.cache,
        "kachima-photo-" + Date.now() + "." + validated.extension,
      );

      await sourceFile.copy(destination);

      if (!destination.exists || !destination.uri.startsWith("file://")) {
        throw new Error("La copie locale de la photo a échoué.");
      }

      setPhoto({
        uri: destination.uri,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
      });
    } catch {
      // A failed copy may leave a partial cache file; remove it best-effort.
      try {
        if (destination?.exists) destination.delete();
      } catch {
        // Do not expose local file paths or native filesystem errors.
      }
      setSelectionError(
        "Impossible de sélectionner ou de copier cette photo. Choisissez une autre image et réessayez.",
      );
    } finally {
      setIsSelectingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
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

import React from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  MESSAGE_TEXT_MAX_CODE_POINTS,
  validateMessageText,
  truncateMessageText,
} from "@kachima/core";

export type MessageReadyScreenProps = {
  imageUri?: string;
  messageText: string;
  onMessageTextChange: (value: string) => void;
  selectionError?: string;
  isSelectingPhoto?: boolean;
  onSelectPhoto: () => void;
  onRemovePhoto: () => void;
  onShare?: () => void;
};

export function MessageReadyScreen({
  imageUri,
  messageText,
  onMessageTextChange,
  selectionError,
  isSelectingPhoto = false,
  onSelectPhoto,
  onRemovePhoto,
  onShare,
}: MessageReadyScreenProps) {
  const messageValidation = validateMessageText(messageText);
  const codePoints = Array.from(messageText).length;

  const handleMessageChange = (value: string) => {
    onMessageTextChange(
      truncateMessageText(value),
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      testID="message-ready-screen"
    >
      <View style={styles.brand}>
        <View style={styles.brandMark}>
          <View style={styles.brandEye} />
        </View>
        <View>
          <Text style={styles.brandName}>KACHIMA</Text>
          <Text style={styles.brandTagline}>LA CONFIDENTIALITÉ EN IMAGE</Text>
        </View>
      </View>

      <Text style={styles.eyebrow}>ESPACE EXPÉDITEUR</Text>
      <Text style={styles.title}>Choisissez votre photo</Text>
      <Text style={styles.subtitle}>
        Sélectionnez une image depuis votre téléphone. Elle sera copiée dans
        l’espace temporaire de KACHIMA pour préparer les prochaines étapes.
      </Text>

      <View style={styles.visual}>
        {imageUri ? (
          <Image
            accessibilityLabel="Aperçu de la photo sélectionnée"
            source={{ uri: imageUri }}
            style={styles.previewImage}
            resizeMode="contain"
          />
        ) : (
          <View style={styles.previewPlaceholder}>
            <Text style={styles.previewIcon}>▧</Text>
            <Text style={styles.previewLabel}>AUCUNE PHOTO SÉLECTIONNÉE</Text>
          </View>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isSelectingPhoto, busy: isSelectingPhoto }}
        disabled={isSelectingPhoto}
        onPress={onSelectPhoto}
        style={({ pressed }) => [
          styles.primaryButton,
          isSelectingPhoto && styles.buttonDisabled,
          pressed && styles.buttonPressed,
        ]}
        testID="select-photo-button"
      >
        {isSelectingPhoto ? (
          <ActivityIndicator color="#071525" />
        ) : (
          <Text style={styles.primaryButtonText}>
            {imageUri ? "Choisir une autre photo" : "Sélectionner une photo"}
          </Text>
        )}
      </Pressable>

      {imageUri ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRemovePhoto}
          style={styles.removeButton}
          testID="remove-photo-button"
        >
          <Text style={styles.removeButtonText}>Retirer cette photo</Text>
        </Pressable>
      ) : null}

      {selectionError ? (
        <View style={styles.errorCard} accessibilityRole="alert">
          <Text style={styles.errorText}>{selectionError}</Text>
        </View>
      ) : null}

      <View style={styles.composerCard}>
        <Text style={styles.statusTitle}>Votre brouillon de message</Text>
        <Text style={styles.statusText}>
          Rédigez un brouillon de 500 points de code Unicode maximum. Le texte
          reste uniquement en mémoire locale ; il n’est pas encore chiffré ni partagé.
        </Text>
        <TextInput
          accessibilityLabel="Texte du brouillon de message"
          accessibilityHint="Maximum 500 points de code Unicode. Le brouillon reste en mémoire locale et n’est pas encore chiffré."
          multiline
          value={messageText}
          onChangeText={handleMessageChange}
          placeholder="Écrivez votre message ici…"
          placeholderTextColor="#7f9caf"
          style={styles.messageInput}
          textAlignVertical="top"
          testID="secret-message-input"
        />
        <View style={styles.counterRow} accessibilityLiveRegion="polite">
          <Text style={styles.counterText}>
            {codePoints} / {MESSAGE_TEXT_MAX_CODE_POINTS}
          </Text>
          <Text
            style={[
              styles.validationText,
              messageValidation.valid
                ? styles.validationReady
                : styles.validationPending,
            ]}
          >
            {messageValidation.valid ? "Message saisi" : "Message requis"}
          </Text>
        </View>
      </View>

      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Étape 1 — Sélection locale</Text>
        <Text style={styles.statusText}>
          Formats acceptés : JPEG, PNG et WebP. Taille maximale : 15 Mo.
        </Text>
        <Text style={styles.statusText}>
          La photo n’est pas envoyée à un serveur par cette étape.
        </Text>
      </View>

      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Fonctions encore en développement</Text>
        <Text style={styles.statusText}>
          Le chiffrement, la dissimulation du message dans l’image et le lecteur
          Web ne sont pas encore raccordés. Aucun message secret final n’a été
          créé ou partagé.
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !onShare }}
        accessibilityHint={
          onShare
            ? "Ouvre le menu de partage du téléphone."
            : "Partage désactivé : le lecteur HTTPS et la création du message chiffré ne sont pas encore raccordés."
        }
        disabled={!onShare}
        onPress={onShare}
        style={[styles.shareButton, !onShare && styles.buttonDisabled]}
        testID="share-button"
      >
        <Text style={styles.shareButtonText}>Partager — bientôt disponible</Text>
      </Pressable>

      <Text style={styles.footer}>
        Le brouillon de texte n’est pas enregistré durablement. Retirer la
        photo supprime la copie temporaire et efface le brouillon de l’écran.
        Cela ne garantit pas l’effacement sécurisé de toutes les traces.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#020b18" },
  content: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 30,
  },
  brand: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 26,
  },
  brandMark: {
    width: 52,
    height: 34,
    borderWidth: 2,
    borderColor: "#f6bd42",
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  brandEye: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 4,
    borderColor: "#00dff5",
  },
  brandName: {
    color: "#f5c65b",
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 3,
  },
  brandTagline: {
    color: "#00d8ee",
    fontSize: 8,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  eyebrow: {
    color: "#00d8ee",
    fontSize: 10,
    letterSpacing: 2,
    marginBottom: 8,
  },
  title: {
    color: "#ffd36a",
    fontSize: 27,
    fontWeight: "800",
    textAlign: "center",
  },
  subtitle: {
    color: "#f3f7ff",
    fontSize: 15,
    lineHeight: 23,
    textAlign: "center",
    marginTop: 10,
    marginBottom: 22,
  },
  visual: {
    width: "100%",
    height: 230,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#00d9f4",
    backgroundColor: "#0c2940",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 18,
  },
  previewImage: { width: "100%", height: "100%" },
  previewPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  previewIcon: { color: "#f5c65b", fontSize: 58 },
  previewLabel: {
    color: "#b9e8ff",
    fontSize: 10,
    letterSpacing: 1.5,
    marginTop: 4,
    textAlign: "center",
  },
  primaryButton: {
    width: "100%",
    minHeight: 52,
    borderRadius: 13,
    backgroundColor: "#f2bd43",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: { opacity: 0.75 },
  buttonDisabled: { opacity: 0.45 },
  primaryButtonText: {
    color: "#071525",
    fontSize: 16,
    fontWeight: "800",
  },
  removeButton: { padding: 12, marginTop: 2 },
  removeButtonText: { color: "#ffbdad", fontSize: 13 },
  errorCard: {
    width: "100%",
    borderRadius: 12,
    padding: 13,
    backgroundColor: "#3b1820",
    borderWidth: 1,
    borderColor: "#e06b76",
    marginTop: 12,
  },
  errorText: {
    color: "#ffe0e2",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  composerCard: {
    width: "100%",
    borderRadius: 15,
    padding: 16,
    backgroundColor: "#061a2b",
    borderWidth: 1,
    borderColor: "#00bfe9",
    marginTop: 16,
  },
  messageInput: {
    minHeight: 130,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#456078",
    backgroundColor: "#031321",
    color: "#f3f7ff",
    padding: 12,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 12,
  },
  counterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  counterText: { color: "#a9c5d8", fontSize: 12 },
  validationText: { fontSize: 12, fontWeight: "700" },
  validationReady: { color: "#8ee2bb" },
  validationPending: { color: "#ffd36a" },
  statusCard: {
    width: "100%",
    borderRadius: 15,
    padding: 16,
    backgroundColor: "#061a2b",
    borderWidth: 1,
    borderColor: "#456078",
    marginTop: 14,
  },
  statusTitle: {
    color: "#ffd15c",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  statusText: {
    color: "#eaf5ff",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
  },
  validationTextReady: { color: "#8ee2bb" },
  shareButton: {
    width: "100%",
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#17435a",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  shareButtonText: { color: "#d9efff", fontSize: 15, fontWeight: "700" },
  footer: {
    color: "#91a9ba",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 18,
  },
});

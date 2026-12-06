import React from "react";
import {
  Image, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";

export type MessageReadyScreenProps = {
  imageUri?: string;
  readerUrl?: string;
  onShare?: () => void;
  onGoHome?: () => void;
};

export function MessageReadyScreen({
  imageUri, readerUrl, onShare, onGoHome,
}: MessageReadyScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.screen} testID="message-ready-screen">
      <View style={styles.brand}>
        <View style={styles.brandMark}><View style={styles.brandEye} /></View>
        <View>
          <Text style={styles.brandName}>KACHIMA</Text>
          <Text style={styles.brandTagline}>LA CONFIDENTIALITÉ EN IMAGE</Text>
        </View>
      </View>

      <View style={styles.visual}>
        {imageUri ? (
          <Image accessibilityLabel="Aperçu de la photo préparée" source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" />
        ) : (
          <View style={styles.previewPlaceholder}>
            <Text style={styles.previewIcon}>▧</Text>
            <Text style={styles.previewLabel}>PHOTO PRÉPARÉE</Text>
          </View>
        )}
        <View style={styles.successMark}><Text style={styles.successCheck}>✓</Text></View>
      </View>

      <Text style={styles.title}>Message secret prêt !</Text>
      <Text style={styles.subtitle}>
        Votre photo contient désormais votre <Text style={styles.cyan}>message chiffré</Text> et dissimulé.
      </Text>

      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Préparation terminée</Text>
        <Text style={styles.statusText}>Votre code confidentiel a été présenté à l’écran précédent.</Text>
        <Text style={styles.statusWarning}>Communiquez le code séparément, jamais avec la photo.</Text>
      </View>

      <View style={styles.shareCard}>
        <Text style={styles.shareTitle}>Partager votre message</Text>
        <Text style={styles.shareDescription}>
          Envoyez la photo et le lien du lecteur KACHIMA avec votre messagerie habituelle.
        </Text>
        {readerUrl ? (
          <Text selectable style={styles.readerUrl}>{readerUrl}</Text>
        ) : (
          <Text style={styles.shareHint}>Le lien définitif sera affiché lorsque l’adresse du lecteur sera configurée.</Text>
        )}
        <Text style={styles.shareHint}>
          Les applications disponibles dépendent de votre appareil.
        </Text>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Partager la photo et le lien KACHIMA"
        disabled={!onShare} onPress={onShare}
        style={({ pressed }) => [styles.primaryButton, !onShare && styles.buttonDisabled, pressed && styles.buttonPressed]}
        testID="share-button">
        <Text style={styles.primaryButtonText}>Partager maintenant</Text>
      </Pressable>

      <Pressable accessibilityRole="button" disabled={!onGoHome} onPress={onGoHome}
        style={[styles.secondaryButton, !onGoHome && styles.buttonDisabled]}>
        <Text style={styles.secondaryButtonText}>←  Revenir à l’accueil</Text>
      </Pressable>

      <Text style={styles.footer}>Votre message n’est pas enregistré par KACHIMA.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#020b18" },
  content: { flexGrow: 1, alignItems: "center", paddingHorizontal: 24, paddingTop: 22, paddingBottom: 28 },
  brand: { width: "100%", flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 26 },
  brandMark: { width: 52, height: 34, borderWidth: 2, borderColor: "#f6bd42", borderRadius: 28, alignItems: "center", justifyContent: "center" },
  brandEye: { width: 19, height: 19, borderRadius: 10, borderWidth: 4, borderColor: "#00dff5" },
  brandName: { color: "#f5c65b", fontSize: 24, fontWeight: "800", letterSpacing: 3 },
  brandTagline: { color: "#00d8ee", fontSize: 8, letterSpacing: 1.5, marginTop: 2 },
  visual: { width: 176, height: 150, borderRadius: 22, borderWidth: 1, borderColor: "#00d9f4", backgroundColor: "#0c2940", alignItems: "center", justifyContent: "center", marginTop: 8, marginBottom: 25 },
  previewImage: { width: 158, height: 132, borderRadius: 15 },
  previewPlaceholder: { alignItems: "center", justifyContent: "center" },
  previewIcon: { color: "#f5c65b", fontSize: 58 },
  previewLabel: { color: "#b9e8ff", fontSize: 10, letterSpacing: 2, marginTop: 4 },
  successMark: { position: "absolute", top: -12, right: -12, width: 40, height: 40, borderRadius: 20, backgroundColor: "#183b32", borderColor: "#d7f65d", borderWidth: 2, alignItems: "center", justifyContent: "center" },
  successCheck: { color: "#efffb0", fontSize: 25, fontWeight: "800" },
  title: { color: "#ffd36a", fontSize: 27, fontWeight: "800", textAlign: "center" },
  subtitle: { color: "#f3f7ff", fontSize: 16, lineHeight: 24, textAlign: "center", marginTop: 10, marginBottom: 22 },
  cyan: { color: "#00dff5", fontWeight: "700" },
  statusCard: { width: "100%", borderRadius: 16, padding: 17, backgroundColor: "#061a2b", borderWidth: 1, borderColor: "#c9952e", marginBottom: 16 },
  statusTitle: { color: "#ffd15c", fontSize: 17, fontWeight: "700", textAlign: "center" },
  statusText: { color: "#eaf5ff", fontSize: 14, textAlign: "center", marginTop: 8 },
  statusWarning: { color: "#ffd36a", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 8 },
  shareCard: { width: "100%", borderRadius: 16, padding: 17, backgroundColor: "#041a2b", borderWidth: 1, borderColor: "#00bfe9", marginBottom: 18 },
  shareTitle: { color: "#ffd15c", fontSize: 19, fontWeight: "800", textAlign: "center" },
  shareDescription: { color: "#e8f4ff", fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 8 },
  readerUrl: { color: "#00dff5", fontSize: 13, textAlign: "center", marginTop: 12 },
  shareHint: { color: "#a9c5d8", fontSize: 11, lineHeight: 16, textAlign: "center", marginTop: 10 },
  primaryButton: { width: "100%", minHeight: 50, borderRadius: 13, backgroundColor: "#f2bd43", alignItems: "center", justifyContent: "center" },
  buttonPressed: { opacity: 0.75 },
  buttonDisabled: { opacity: 0.45 },
  primaryButtonText: { color: "#071525", fontSize: 17, fontWeight: "800" },
  secondaryButton: { width: "100%", minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: "#f5d875", alignItems: "center", justifyContent: "center", marginTop: 12 },
  secondaryButtonText: { color: "#fff", fontSize: 15 },
  footer: { color: "#91a9ba", fontSize: 11, textAlign: "center", marginTop: 18 },
});

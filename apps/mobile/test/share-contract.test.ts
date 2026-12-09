import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  MAX_PHOTO_BYTES,
  validatePhotoAsset,
} from "../src/services/photoSelection";
import {
  MESSAGE_TEXT_MAX_CODE_POINTS,
  validateMessageText,
} from "@kachima/core";

test("la validation accepte les images JPEG, PNG et WebP de taille autorisée", () => {
  for (const mimeType of ["image/jpeg", "image/png", "image/webp"]) {
    const result = validatePhotoAsset({ mimeType, sizeBytes: 1024 });
    assert.equal(result.mimeType, mimeType);
    assert.equal(result.sizeBytes, 1024);
  }
});

test("la validation refuse les formats non image ou non pris en charge", () => {
  for (const mimeType of ["image/gif", "image/heic", "application/pdf", undefined]) {
    assert.throws(() => validatePhotoAsset({ mimeType, sizeBytes: 1024 }));
  }
});

test("la validation refuse les fichiers vides, sans taille ou supérieurs à 15 Mo", () => {
  assert.throws(() => validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: 0 }));
  assert.throws(() => validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: null }));
  assert.throws(() =>
    validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: MAX_PHOTO_BYTES + 1 }),
  );
  assert.equal(
    validatePhotoAsset({ mimeType: "image/jpeg", sizeBytes: MAX_PHOTO_BYTES }).sizeBytes,
    MAX_PHOTO_BYTES,
  );
});

test("le contrat partagé conserve la limite de 500 points de code Unicode", () => {
  assert.equal(MESSAGE_TEXT_MAX_CODE_POINTS, 500);
  assert.equal(validateMessageText("😀".repeat(500)).valid, true);
  assert.equal(validateMessageText("😀".repeat(501)).valid, false);
  assert.equal(validateMessageText("   ").valid, false);
});

test("l’écran décrit la sélection et ne prétend pas avoir chiffré un message", async () => {
  const source = await readFile("src/screens/MessageReadyScreen.tsx", "utf8");

  assert.match(source, /Choisissez votre photo/);
  assert.match(source, /Sélectionner une photo/);
  assert.match(source, /Formats acceptés : JPEG, PNG et WebP/);
  assert.match(source, /Le chiffrement, la dissimulation du message/);
  assert.match(source, /MESSAGE_TEXT_MAX_CODE_POINTS/);
  assert.doesNotMatch(source, /Message secret prêt|message chiffré|Préparation terminée/);
});

test("l’application copie la photo dans le cache local sans l’envoyer au serveur", async () => {
  const source = await readFile("App.tsx", "utf8");

  assert.match(source, /launchImageLibraryAsync/);
  assert.match(source, /new File\(\s*Paths\.cache/);
  assert.match(source, /sourceFile\.copy\(destination\)/);
  assert.match(source, /validatePhotoAsset/);
  assert.ok(source.includes('setMessageText("");'));
  assert.doesNotMatch(source, /fetch\(|axios|upload/i);
});

test("le service de partage exige un fichier local, un lien HTTPS et un MIME image", async () => {
  const source = await readFile("src/services/shareMessage.ts", "utf8");

  assert.match(source, /file:\/\//);
  assert.match(source, /https:/);
  assert.match(source, /image\//);
  assert.match(source, /Share\.open/);
  assert.match(source, /failOnCancel: false/);
  assert.doesNotMatch(source, /console\.(log|warn|error)/);
});

test("la configuration Expo déclare les modules natifs nécessaires", async () => {
  const source = await readFile("app.json", "utf8");

  assert.match(source, /expo-image-picker/);
  assert.match(source, /react-native-share/);
});

test("le conteneur garde le partage désactivé tant que le lecteur réel n’existe pas", async () => {
  const source = await readFile("src/containers/MessageReadyContainer.tsx", "utf8");

  assert.match(source, /shareMessage/);
  assert.ok(source.includes("const readerUrl: string | undefined = undefined"));
  assert.match(source, /canShare/);
  assert.match(source, /onMessageTextChange/);
});

test("le fichier temporaire partiel est supprimé si la copie locale échoue", async () => {
  const source = await readFile("App.tsx", "utf8");

  assert.match(source, /let destination: File \| undefined/);
  assert.match(source, /destination = new File\(/);
  assert.match(source, /if \(destination\?\.exists\) destination\.delete\(\)/);
  assert.match(source, /const removePartialCopy = \(\) =>/);
  assert.match(source, /if \(destination\?\.exists\) destination\.delete\(\)/);
});


test("le suivi de sélection invalide les réponses asynchrones obsolètes", async () => {
  const { createSelectionRequestTracker } = await import(
    "../src/services/selectionRequest"
  );
  const tracker = createSelectionRequestTracker();
  const firstRequest = tracker.begin();

  assert.equal(tracker.isCurrent(firstRequest), true);

  const secondRequest = tracker.begin();
  assert.equal(tracker.isCurrent(firstRequest), false);
  assert.equal(tracker.isCurrent(secondRequest), true);

  tracker.cancel();
  assert.equal(tracker.isCurrent(secondRequest), false);
});

test("l’application annule une sélection en attente au retrait de la photo", async () => {
  const source = await readFile("App.tsx", "utf8");

  assert.match(source, /createSelectionRequestTracker/);
  assert.match(source, /selectionRequestRef\.current\.isCurrent\(requestId\)/);
  assert.match(source, /selectionRequestRef\.current\.cancel\(\)/);
  assert.match(source, /removePartialCopy\(\)/);
  assert.match(source, /selectingRef\.current/);
});


test("le compteur de message est annoncé et la limite est expliquée aux lecteurs d’écran", async () => {
  const source = await readFile("src/screens/MessageReadyScreen.tsx", "utf8");

  assert.match(source, /accessibilityHint="Maximum 500 points de code Unicode/);
  assert.match(source, /accessibilityLiveRegion="polite"/);
  assert.match(source, /accessibilityState=\{\{ disabled: isSelectingPhoto, busy: isSelectingPhoto \}\}/);
  assert.match(source, /accessibilityState=\{\{ disabled: !onShare \}\}/);
  assert.doesNotMatch(source, /maxLength=/);
});


test("l’application présente le texte comme un brouillon local non chiffré", async () => {
  const source = await readFile("src/screens/MessageReadyScreen.tsx", "utf8");

  assert.match(source, /Votre brouillon de message/);
  assert.match(source, /Texte du brouillon de message/);
  assert.match(source, /n’est pas encore chiffré ni partagé/);
  assert.match(source, /Partage désactivé : le lecteur HTTPS/);
  assert.doesNotMatch(source, /Votre message secret/);
});

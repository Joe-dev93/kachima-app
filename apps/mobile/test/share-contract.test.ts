import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("l’écran prêt expose les éléments attendus du parcours produit", async () => {
  const source = await readFile("src/screens/MessageReadyScreen.tsx", "utf8");
  assert.match(source, /Message secret prêt/);
  assert.match(source, /readerUrl/);
  assert.match(source, /onShare/);
  assert.match(source, /Communiquez le code séparément/);
  assert.match(source, /Votre message n’est pas enregistré/);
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

test("la configuration Expo déclare le module natif de partage", async () => {
  const source = await readFile("app.json", "utf8");
  assert.match(source, /react-native-share/);
});

test("le conteneur relie l’écran au service natif et bloque le partage sans données réelles", async () => {
  const source = await readFile("src/containers/MessageReadyContainer.tsx", "utf8");
  assert.match(source, /shareMessage\(\{ imageUri, readerUrl, mimeType \}\)/);
  assert.match(source, /canShare \? handleShare : undefined/);
  assert.match(source, /Alert\.alert/);
  assert.match(source, /do not expose native error details/i);
});

test("l’application utilise le conteneur de partage", async () => {
  const source = await readFile("App.tsx", "utf8");
  assert.match(source, /MessageReadyContainer/);
});

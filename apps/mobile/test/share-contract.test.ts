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

test("l’application ne simule pas un partage natif non implémenté", async () => {
  const source = await readFile("App.tsx", "utf8");
  assert.doesNotMatch(source, /reader\.kachima\.app/);
});

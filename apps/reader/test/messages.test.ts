import assert from "node:assert/strict";
import test from "node:test";
import {
  describeImageError,
  HOW_IT_WORKS_STEPS,
  IMAGE_ERROR_MESSAGES,
  MISSING_REFERENCE_MESSAGE,
} from "../src/lib/messages";

test("chaque motif de refus d'image a un message explicite", () => {
  const reasons = ["missing", "unsupported-type", "too-large", "invalid-content", "dimensions-too-large"] as const;
  for (const reason of reasons) {
    assert.ok(describeImageError(reason).length > 20, reason);
  }
  assert.deepEqual(Object.keys(IMAGE_ERROR_MESSAGES).sort(), [...reasons].sort());
});

test("un contenu illisible déconseille la capture d'écran", () => {
  assert.match(describeImageError("invalid-content"), /capture d’écran/);
});

test("les messages ne promettent aucune fonction de sécurité non active", () => {
  const all = [...Object.values(IMAGE_ERROR_MESSAGES), MISSING_REFERENCE_MESSAGE, ...HOW_IT_WORKS_STEPS].join(" ");
  assert.match(HOW_IT_WORKS_STEPS[1], /pas encore active/);
  assert.match(HOW_IT_WORKS_STEPS[2], /pas encore actif/);
  assert.doesNotMatch(all, /chiffré de bout en bout|garanti/i);
});

test("le lien invalide invite à redemander le lien", () => {
  assert.match(MISSING_REFERENCE_MESSAGE, /expéditeur/);
});

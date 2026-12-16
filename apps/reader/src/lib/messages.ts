import type { ImageValidation } from "./reader";

type ImageErrorReason = Extract<ImageValidation, { valid: false }>["reason"];

const SCREENSHOT_ADVICE =
  "N’utilisez pas une capture d’écran : elle abîme la photo. Enregistrez la photo reçue depuis la messagerie, puis choisissez ce fichier.";

export const IMAGE_ERROR_MESSAGES: Record<ImageErrorReason, string> = {
  missing: "Aucune image sélectionnée. Choisissez la photo que vous avez reçue.",
  "unsupported-type":
    "Format non accepté. Choisissez un fichier JPEG, PNG ou WebP (pas de HEIC, GIF, PDF ou vidéo).",
  "too-large":
    "Fichier vide ou supérieur à 15 Mo. Choisissez la photo d’origine, sans la modifier.",
  "invalid-content": `Ce fichier n’est pas une image JPEG, PNG ou WebP lisible. ${SCREENSHOT_ADVICE}`,
  "dimensions-too-large":
    "Cette image dépasse les dimensions prises en charge (12 000 pixels par côté et 24 mégapixels au total). Choisissez la photo reçue sans la redimensionner.",
};

export function describeImageError(reason: ImageErrorReason): string {
  return IMAGE_ERROR_MESSAGES[reason];
}

export const MISSING_REFERENCE_MESSAGE =
  "Lien sans référence KACHIMA valide. Vérifiez que vous avez copié le lien en entier, ou demandez-le de nouveau à l’expéditeur.";

export const UNVERIFIABLE_FILE_MESSAGE =
  "Impossible de vérifier ce fichier. Choisissez une autre image ou réessayez.";

export const HOW_IT_WORKS_STEPS: readonly string[] = [
  "Choisissez la photo que vous avez reçue (sans capture d’écran).",
  "Saisissez le code à quatre chiffres reçu séparément. Cette étape n’est pas encore active.",
  "Le message s’affichera 15 secondes puis disparaîtra. Le déchiffrement n’est pas encore actif.",
];

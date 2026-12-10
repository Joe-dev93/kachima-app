import { useEffect, useRef, useState } from "react";
import { createSelectionRequestTracker } from "./lib/selectionRequest";
import {
  getMessageReference,
  getRemainingPreviewSeconds,
  READER_LOCAL_PREVIEW_DURATION_MS,
  validateReaderImageDecoded,
} from "./lib/reader";

type SelectedImage = {
  file: File;
  url: string;
};

function getImageError(reason: string): string {
  if (reason === "missing") return "Aucune image sélectionnée.";
  if (reason === "unsupported-type") {
    return "Format non accepté. Choisissez un fichier JPEG, PNG ou WebP.";
  }
  if (reason === "invalid-content") {
    return "Le contenu du fichier ne correspond pas à une image JPEG, PNG ou WebP valide.";
  }
  if (reason === "dimensions-too-large") {
    return "Cette image dépasse les dimensions prises en charge (12 000 pixels par côté et 24 mégapixels au total).";
  }
  return "Image vide ou supérieure à 15 Mo.";
}

export function ReaderApp() {
  const reference = getMessageReference(window.location.pathname);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionRequestRef = useRef(createSelectionRequestTracker());
  const [image, setImage] = useState<SelectedImage>();
  const [error, setError] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [previewStartedAt, setPreviewStartedAt] = useState<number>();
  const [remainingPreviewSeconds, setRemainingPreviewSeconds] = useState(15);

  useEffect(() => {
    return () => {
      if (image?.url) URL.revokeObjectURL(image.url);
    };
  }, [image?.url]);

  useEffect(() => {
    if (previewStartedAt === undefined) return;

    const endsAt = previewStartedAt + READER_LOCAL_PREVIEW_DURATION_MS;
    const intervalId = window.setInterval(() => {
      const remaining = getRemainingPreviewSeconds(endsAt, Date.now());
      setRemainingPreviewSeconds(remaining);

      if (remaining === 0) {
        selectionRequestRef.current.cancel();
        setPreviewStartedAt(undefined);
        setRemainingPreviewSeconds(15);
        setImage(undefined);
        if (inputRef.current) inputRef.current.value = "";
      }
    }, 250);

    return () => window.clearInterval(intervalId);
  }, [previewStartedAt]);


  useEffect(() => {
    return () => selectionRequestRef.current.cancel();
  }, []);

  async function handleChooseImage(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    const requestId = selectionRequestRef.current.begin();

    setError("");
    setPreviewStartedAt(undefined);
    setRemainingPreviewSeconds(15);
    // Do not leave a previously selected image available while a new file is checked.
    setImage(undefined);
    setIsValidating(true);

    try {
      const validation = await validateReaderImageDecoded(
        file,
        (source) => createImageBitmap(source),
      );
      if (!selectionRequestRef.current.isCurrent(requestId)) return;

      if (!validation.valid) {
        setError(getImageError(validation.reason));
        setImage(undefined);
        input.value = "";
        return;
      }

      if (!file) return;
      setImage({ file, url: URL.createObjectURL(file) });
    } catch {
      if (!selectionRequestRef.current.isCurrent(requestId)) return;
      setError("Impossible de vérifier ce fichier. Choisissez une autre image.");
      setImage(undefined);
      input.value = "";
    } finally {
      if (selectionRequestRef.current.isCurrent(requestId)) {
        setIsValidating(false);
      }
    }
  }

  function handleStartTimedPreview() {
    if (!image || previewStartedAt !== undefined) return;
    setRemainingPreviewSeconds(15);
    setPreviewStartedAt(Date.now());
  }

  function handleRemoveImage() {
    selectionRequestRef.current.cancel();
    setPreviewStartedAt(undefined);
    setRemainingPreviewSeconds(15);
    setImage(undefined);
    setError("");
    setIsValidating(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <main className="shell">
      <header>
        <b>KACHIMA</b>
        <small>LA CONFIDENTIALITÉ EN IMAGE</small>
      </header>

      <section>
        <label>ESPACE DESTINATAIRE</label>
        <h1>Lire un message</h1>
        <p role={reference ? undefined : "alert"}>
          {reference
            ? "Référence reçue. Elle identifie le message mais ne donne pas l’autorisation de le lire."
            : "Lien sans référence KACHIMA valide. Vérifiez le lien reçu avant de continuer."}
        </p>

        {reference ? (
          <label className="upload" htmlFor="photo">
            ＋
            <strong>Sélectionner la photo reçue</strong>
            <small id="image-help">JPEG, PNG ou WebP · 15 Mo maximum</small>
            <input
              ref={inputRef}
              id="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleChooseImage}
              disabled={isValidating}
              aria-describedby={error ? "image-error" : "image-help"}
            />
          </label>
        ) : null}

        {isValidating ? (
          <p role="status" aria-live="polite">Vérification et décodage de l’image…</p>
        ) : null}
        {error ? <p id="image-error" role="alert">{error}</p> : null}

        {image ? (
          <div>
            {previewStartedAt === undefined ? (
              <>
                <p>Photo sélectionnée et vérifiée localement.</p>
                <button type="button" onClick={handleStartTimedPreview}>
                  Afficher l’aperçu pendant 15 secondes
                </button>
              </>
            ) : (
              <>
                <img src={image.url} alt="Aperçu local temporaire de la photo reçue" />
                <p role="status" aria-live="polite">
                  Aperçu temporaire : {remainingPreviewSeconds} seconde(s) restante(s).
                </p>
                <button type="button" onClick={handleRemoveImage}>
                  Arrêter l’aperçu
                </button>
              </>
            )}
          </div>
        ) : null}

        <aside>
          <strong>Lecteur en cours de construction</strong>
          <p>
            La photo reste dans ce navigateur et n’est pas envoyée à un serveur
            par cette étape.
          </p>
          <p>
            La vérification du code, l’autorisation serveur et le déchiffrement
            ne sont pas activés. Aucun code n’est demandé et aucun contenu
            secret n’est affiché.
          </p>
          <p>
            L’aperçu de 15 secondes est une simulation locale de l’interface :
            il ne déchiffre aucun message et ne garantit pas l’effacement de la mémoire.
          </p>
        </aside>
      </section>

      <footer>
        Sans stockage de la photo sur les serveurs KACHIMA à cette étape.
      </footer>
    </main>
  );
}

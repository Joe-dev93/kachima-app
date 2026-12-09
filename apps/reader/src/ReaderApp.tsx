import { useEffect, useRef, useState } from "react";
import {
  getMessageReference,
  validateReaderImageContent,
} from "./lib/reader";
import { createSelectionRequestTracker } from "./lib/selectionRequest";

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
  return "Image vide ou supérieure à 15 Mo.";
}

export function ReaderApp() {
  const reference = getMessageReference(window.location.pathname);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionRequestRef = useRef(createSelectionRequestTracker());
  const [image, setImage] = useState<SelectedImage>();
  const [error, setError] = useState("");
  const [isValidating, setIsValidating] = useState(false);

  useEffect(() => {
    return () => {
      if (image?.url) URL.revokeObjectURL(image.url);
    };
  }, [image?.url]);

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
    setIsValidating(true);

    try {
      const validation = await validateReaderImageContent(file);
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

  function handleRemoveImage() {
    selectionRequestRef.current.cancel();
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
          <p role="status" aria-live="polite">Vérification du format de l’image…</p>
        ) : null}
        {error ? <p id="image-error" role="alert">{error}</p> : null}

        {image ? (
          <div>
            <img src={image.url} alt="Aperçu local de la photo reçue" />
            <p>Photo sélectionnée et vérifiée localement.</p>
            <button type="button" onClick={handleRemoveImage}>
              Retirer cette photo
            </button>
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
        </aside>
      </section>

      <footer>
        Sans stockage de la photo sur les serveurs KACHIMA à cette étape.
      </footer>
    </main>
  );
}

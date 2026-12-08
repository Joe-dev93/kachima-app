import { useEffect, useRef, useState } from "react";
import { getMessageReference, validateReaderImage } from "./lib/reader";

type SelectedImage = {
  file: File;
  url: string;
};

function getImageError(reason: string): string {
  if (reason === "missing") return "Aucune image sélectionnée.";
  if (reason === "unsupported-type") {
    return "Format non accepté. Choisissez un fichier JPEG, PNG ou WebP.";
  }
  return "Image vide ou supérieure à 15 Mo.";
}

export function ReaderApp() {
  const reference = getMessageReference(window.location.pathname);
  const inputRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<SelectedImage>();
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (image?.url) URL.revokeObjectURL(image.url);
    };
  }, [image?.url]);

  function handleChooseImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    const validation = validateReaderImage(file);

    if (!validation.valid) {
      setError(getImageError(validation.reason));
      setImage(undefined);
      event.currentTarget.value = "";
      return;
    }

    if (!file) return;
    setError("");
    setImage({ file, url: URL.createObjectURL(file) });
  }

  function handleRemoveImage() {
    setImage(undefined);
    setError("");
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
            <small>JPEG, PNG ou WebP · 15 Mo maximum</small>
            <input
              ref={inputRef}
              id="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleChooseImage}
            />
          </label>
        ) : null}

        {error ? <p role="alert">{error}</p> : null}

        {image ? (
          <div>
            <img src={image.url} alt="Aperçu local de la photo reçue" />
            <p>{image.file.name}</p>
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

# Lecteur Web KACHIMA

Première fondation React + TypeScript du lecteur destinataire, accessible depuis un navigateur sans installation.

## Fonctionnalités présentes
- Route `/read/:messageReference` et contrôle de forme de la référence. Une référence identifie un message, mais ne prouve aucun droit d'accès.
- Sélection locale et aperçu d'une image JPEG, PNG ou WebP de 15 Mo maximum.
- Révocation de l'URL locale d'aperçu au retrait ou au démontage.
- Aucun envoi de photo, aucune saisie de code et aucun contenu secret affiché.

## Non implémenté
La vérification du code, l'autorisation API, le transport d'un paquet chiffré, l'extraction stéganographique, le déchiffrement et l'affichage temporaire de 15 secondes ne sont pas actifs. Cette fondation n'est pas encore un lecteur de message fonctionnel.

OPAQUE + OPRF à seuil reste une piste de laboratoire et n'est pas validée pour la production. Les contrats API V1 contiennent encore des champs historiques `accessCode` incompatibles avec la règle de sécurité actuelle. Le lecteur ne les utilise pas et ne doit pas appeler les routes métier avant révision coordonnée des contrats et validation du protocole.

## Commandes
Depuis la racine du monorepo : `npm install --no-audit --no-fund`, `npm run test --workspace=@kachima/reader`, `npm run typecheck --workspace=@kachima/reader`, `npm run build --workspace=@kachima/reader`.

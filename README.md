# KACHIMA

KACHIMA est un projet d'application mobile qui permet de chiffrer un message privé, de le dissimuler dans une image et de partager cette image via les plateformes existantes (WhatsApp, Telegram, X, TikTok, etc.).

KACHIMA **n'est pas une messagerie** : elle ne gère ni conversations, ni contacts, ni fil de discussion. Le destinataire lit le message dans un lecteur Web, sans installer l'application et sans créer de compte.

## Parcours

- **Expéditeur :** prépare une photo, rédige un message (500 caractères maximum), le chiffre et le dissimule dans l'image, puis partage la photo et le lien du lecteur. Le code à quatre chiffres est communiqué séparément.
- **Destinataire :** ouvre le lecteur Web, importe la photo, saisit le code et consulte le message pendant 15 secondes après déchiffrement réussi.

## Documentation

- [Architecture fonctionnelle V1](docs/architecture-fonctionnelle-v1.md)
- [Documentation générale](docs/README.md)
- [Identité visuelle et maquettes](design/README.md)

## Statut

Projet en phase de spécification et de prototypage. Les choix cryptographiques, la stratégie de stéganographie et la compatibilité avec les plateformes de partage doivent être validés par des tests avant toute affirmation de sécurité ou de compatibilité.

## Architecture technique

Socle validé : React Native + Expo pour le mobile, React pour le lecteur Web, Node.js + Fastify pour le service minimal de sécurité, PostgreSQL et Redis pour les données techniques et la limitation des tentatives. Le code partagé sera en TypeScript.

- [Architecture technique V1](docs/architecture-technique-v1.md)
- [Décision ADR-002 — Socle technique](docs/decisions/ADR-002-socle-technique.md)

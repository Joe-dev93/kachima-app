# Documentation de KACHIMA

Ce dossier regroupe les spécifications fonctionnelles, l'architecture, les décisions techniques et les exigences de sécurité du projet.

## Documents

- [Architecture fonctionnelle V1](architecture-fonctionnelle-v1.md) — parcours expéditeur/destinataire, rôle des composants, flux de données, règles retenues et points de sécurité à résoudre.

Les documents de spécification distinguent les décisions déjà retenues des hypothèses et des sujets qui nécessitent encore validation. Aucune garantie de sécurité ou de compatibilité avec les plateformes tierces ne doit être annoncée avant les tests correspondants.

- [ADR-001 — Service minimal de sécurité](decisions/ADR-001-service-securite-minimal.md) — décision acceptée : contrôle des tentatives et autorisation d'accès, sans stockage des photos ni des messages.

- [Architecture technique V1](architecture-technique-v1.md) — applications, stockage, bibliothèques partagées et ordre de réalisation.
- [ADR-002 — Socle technique](decisions/ADR-002-socle-technique.md) — orientation validée : React Native/Expo, React, Node.js/Fastify, PostgreSQL, Redis et TypeScript.

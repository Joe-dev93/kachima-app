# ADR-002 — Socle technique du projet

- **Statut :** orientation technique validée
- **Date :** 5 décembre 2026

## Décision

Le projet adopte un socle commun TypeScript, organisé en monorepo, avec trois applications et des bibliothèques partagées.

| Domaine | Technologie retenue |
|---|---|
| Application mobile | React Native + Expo + TypeScript |
| Lecteur Web | React + TypeScript |
| API de sécurité | Node.js + Fastify |
| Base de données | PostgreSQL |
| Limitation des tentatives / état temporaire | Redis |
| Code partagé | Packages TypeScript dans le monorepo |

## Organisation cible

```text
kachima-app/
├── apps/
│   ├── mobile/        # Application Android / iOS
│   ├── reader/        # Lecteur Web
│   └── api/           # Service minimal de sécurité
├── packages/
│   ├── core/          # Types et règles métier communes
│   ├── crypto/        # Primitives et protocole cryptographique
│   └── steganography/ # Encodage et extraction dans l'image
├── docs/
└── README.md
```

## Principes de mise en œuvre

- TypeScript est le langage commun des applications et bibliothèques.
- Le lecteur Web doit fonctionner sans installation ni compte destinataire.
- Le chiffrement, l'extraction de l'image et le déchiffrement sont exécutés localement autant que possible.
- L'API ne reçoit ni photo, ni message en clair, ni paquet chiffré contenant le message.
- PostgreSQL conserve uniquement les métadonnées nécessaires au contrôle des accès.
- Redis est envisagé pour la limitation distribuée des tentatives, les temporisations et les états à courte durée de vie.
- Les secrets et les codes en clair ne doivent jamais être écrits dans les journaux.
- Les dépendances et bibliothèques cryptographiques devront être choisies après vérification de leur maintenance, de leur compatibilité mobile/Web et de leur modèle de sécurité.

## Périmètre du premier prototype

Le premier prototype doit valider un échange de bout en bout avec un format d'image et un parcours de partage maîtrisés. Il ne doit pas prétendre être compatible avec toutes les plateformes sociales tant que les tests de recompression n'ont pas été menés.

## Points restant ouverts

Cette décision fixe le socle logiciel, pas encore :
- le protocole cryptographique détaillé ;
- la stratégie exacte de dérivation et de remise des clés ;
- le format binaire du paquet secret ;
- la méthode de stéganographie et sa résistance à la recompression ;
- l'hébergeur, les environnements et les coûts d'exploitation ;
- les versions précises et la politique de mise à jour des dépendances.

---
Cette orientation pourra être ajustée si un prototype ou une revue de sécurité révèle une incompatibilité ou un risque.

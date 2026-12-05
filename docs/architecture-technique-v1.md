# Architecture technique — V1

Ce document décrit le socle technique validé pour KACHIMA. Il complète l'[architecture fonctionnelle](architecture-fonctionnelle-v1.md) et la [décision ADR-002](decisions/ADR-002-socle-technique.md).

## 1. Applications

### Mobile — React Native, Expo, TypeScript
Application expéditeur. Elle gère les permissions caméra/photothèque, la rédaction du message, le chiffrement, la préparation de l'image et le partage natif.

### Lecteur Web — React, TypeScript
Application destinataire accessible par URL. Elle permet de sélectionner localement une image, saisir le code, extraire le paquet secret, demander l'autorisation au service et déchiffrer localement.

### API — Node.js, Fastify
Service minimal de sécurité. Il contrôle les tentatives et délivre une autorisation de déverrouillage. Il ne reçoit pas les images, le message en clair ou le paquet chiffré embarqué.

## 2. Stockage

- **PostgreSQL :** métadonnées minimales des messages, vérificateurs de codes, états, dates d'expiration et révocation, selon le protocole final.
- **Redis :** limitation des tentatives, temporisations et données temporaires anti-abus.
- Aucun stockage serveur des photos ou du contenu des messages.

Les données exactes, leur durée de conservation et les index devront être précisés dans le schéma de données avant mise en production.

## 3. Bibliothèques partagées

- `packages/core` : types, validations et règles métier communes.
- `packages/crypto` : protocole cryptographique, gestion des nonces et formats de données.
- `packages/steganography` : encodage, extraction et détection d'altération des images.

Ces bibliothèques ne doivent pas être implémentées avec des algorithmes cryptographiques maison. Elles s'appuieront sur des primitives et bibliothèques reconnues, après étude de compatibilité et revue de sécurité.

## 4. Ordre de réalisation

1. Définir les contrats de données et les états d'un message.
2. Prototyper le paquet secret et le chiffrement authentifié.
3. Prototyper l'encodage/extraction d'image sur un format initial limité.
4. Construire le lecteur Web et vérifier un cycle local complet.
5. Construire l'API de contrôle des tentatives et le mécanisme de remise du secret.
6. Intégrer le parcours mobile et le partage natif.
7. Tester les transformations d'images des plateformes tierces.

## 5. Conditions de sécurité

Aucune mise en production avant :
- une spécification cryptographique documentée ;
- une protection contre les essais hors ligne et en ligne ;
- une analyse des données et journaux envoyés au serveur ;
- des tests de rejeu, expiration, révocation et limitation des tentatives ;
- des tests de robustesse et de compatibilité des images ;
- une revue de sécurité indépendante adaptée au niveau de risque.

Le délai d'affichage de quinze secondes est une règle d'interface et non une garantie contre les captures ou copies.

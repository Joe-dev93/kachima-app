# ADR-003 — Application Android native Kotlin + Jetpack Compose

- **Statut :** décision d'architecture approuvée par instruction explicite de l'utilisateur
- **Date :** 10 décembre 2026
- **Remplace :** ADR-002 uniquement pour la cible Android ; le lecteur Web et l'API restent inchangés.

## Contexte

Le cahier des charges `KACHIMA_AI_BUILD_SPEC.md` demande une application Android native Kotlin + Jetpack Compose. L'ADR-002 retenait initialement React Native/Expo pour l'application mobile. L'instruction explicite de suivre le cahier des charges rouvre et remplace ce choix pour Android.

## Décision

- La cible Android devient Kotlin + Jetpack Compose Material 3.
- Le lecteur reste React + TypeScript et doit continuer à fonctionner dans un navigateur sans installation.
- L'API reste Node.js/Fastify et PostgreSQL ; aucune route sensible n'est activée par cette décision.
- Le module Android natif est développé dans `apps/android-native`.
- Le module Expo existant est conservé pendant la migration afin de ne pas perdre une base fonctionnelle ni casser le lecteur. Il ne sera retiré de la cible Android qu'après parité fonctionnelle, tests et CI démontrés.
- `FLAG_SECURE` est appliqué sur l'activité Android native.
- La validation locale des images doit vérifier signature, MIME décodé et limites de dimensions avant toute future intégration de traitement.

## Limites de cette décision

Cette migration d'interface ne valide aucun protocole cryptographique. Elle n'autorise pas l'implémentation du PIN, d'OPAQUE, d'un grant, du transfert de secret, de la révocation ou de la persistance de matériel de déverrouillage. Ces éléments restent bloqués par `docs/protocole-acces-deverrouillage-v1.md`, qui indique explicitement qu'aucune primitive ni aucun protocole n'est approuvé pour implémentation.

Aucun second secret utilisateur ne peut être introduit. Aucune photo, aucun message en clair, aucun PIN ni aucune clé de déchiffrement en clair ne peut être persisté dans PostgreSQL.

## Plan de migration

1. Créer le module natif, son workflow de tests et une APK debug autonome.
2. Porter les fonctions mobiles existantes : sélection/validation de photo, gestion temporaire locale et interface de préparation.
3. Raccorder le partage natif uniquement après disponibilité d'une création sécurisée et d'une URL HTTPS réelle.
4. Raccorder le protocole cryptographique uniquement après validation formelle et tests interopérables Web/Android/serveur.
5. Démontrer le parcours complet, les tests de sécurité et la révocation avant de retirer l'ancien parcours Android Expo.
6. Configurer une signature Release persistante via secrets protégés ; ne jamais versionner le keystore.

## Critères de sortie

- Build Kotlin/Compose reproductible sur CI.
- Tests unitaires et tests Android verts.
- Parité des fonctions mobiles validée.
- Parcours expéditeur → lecteur Web testé de bout en bout avec protocole approuvé.
- APK Release signée, vérifiée avec `apksigner`, et clé de signature sauvegardée hors du dépôt.

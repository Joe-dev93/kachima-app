# ADR-004 — Périmètre des plateformes : expéditeur Android seul, destinataire via le lecteur Web

- **Statut :** décision du propriétaire du dépôt (option 1 choisie le 14 décembre 2026)
- **Date :** 14 décembre 2026
- **Complète :** ADR-003 (application Android native Kotlin + Jetpack Compose)

## Contexte

Une version installable de l'application pour Windows et macOS a été envisagée. L'application actuelle est native Android (Kotlin + Compose). La porter vers Windows et macOS (Compose Multiplatform) toucherait à la structure, au sélecteur de photo, aux permissions et à la signature, avec une version par système, alors que le protocole d'accès (PIN, chiffrement, grant) n'est pas approuvé et bloque déjà la suite du produit sur Android.

## Décision

- **Expéditeur :** application Android uniquement pour l'instant. Aucun portage Windows, macOS ou iOS n'est engagé.
- **Destinataire :** lecteur Web (`apps/reader`, React + TypeScript), utilisable dans un navigateur sur PC, Mac et téléphone, sans installation ni compte.
- **Test sur PC :** l'APK se teste avec l'émulateur Android d'Android Studio ; ce n'est pas une installation native.

## Conséquences

- Aucun changement de code. Le lecteur Web reste une fondation (sélection locale et aperçu) ; ses fonctions de vérification, d'autorisation et de déchiffrement dépendent de l'approbation du protocole d'accès et ne sont pas lancées ici.
- Une version Web de l'expéditeur ou un portage Compose Multiplatform pourra être rouvert par un nouvel ADR, après l'approbation du protocole, avec une étude d'impact préalable.

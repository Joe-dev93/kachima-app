# Application mobile KACHIMA

Application expéditeur Android/iOS basée sur React Native, Expo SDK 58 et TypeScript.

## Fonctionnalité disponible dans ce lot

L’application permet de :
- demander l’autorisation d’accéder à la photothèque ;
- sélectionner une image JPEG, PNG ou WebP ;
- refuser les fichiers vides, non identifiés ou supérieurs à 15 Mo ;
- copier l’image dans le cache privé de l’application ;
- afficher l’aperçu et retirer la copie temporaire.

La copie temporaire est créée localement avec expo-file-system. Ce parcours ne transmet pas la photo à l’API.

## Limites explicites

Ce lot ne chiffre pas le message, ne le dissimule pas dans l’image et ne crée pas de lien lecteur. Le partage natif reste désactivé tant qu’une URL HTTPS réelle du lecteur n’est pas disponible. Le lecteur Web, le protocole cryptographique complet et la destruction sécurisée ne sont pas implémentés ici.

La copie dans le cache n’est pas une garantie d’effacement sécurisé. Le bouton « Retirer cette photo » demande la suppression du fichier temporaire courant ; cela ne prouve pas l’effacement physique de toutes ses traces.

## Installation et lancement

Depuis la racine du monorepo :

1. Exécuter npm install.
2. Exécuter npx expo install expo-image-picker expo-file-system depuis le workspace mobile si les versions doivent être réalignées.
3. Exécuter npm run typecheck --workspace=@kachima/mobile.
4. Exécuter npm run test --workspace=@kachima/mobile.
5. Lancer npx expo start --project-dir apps/mobile.

Le module react-native-share nécessite un build natif de développement. Expo Go ne fournit pas ce module natif ; la sélection et l’aperçu de photo devront être testés avec un development build compatible pour valider l’ensemble de l’application.

Après modification des plugins natifs, reconstruire le client Android/iOS.

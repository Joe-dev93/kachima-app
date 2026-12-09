# Application mobile KACHIMA

Application expéditeur Android/iOS basée sur React Native, Expo SDK 58 et TypeScript.

## Fonctionnalités présentes dans cette étape

- Sélection d’une photo dans la photothèque Android/iOS.
- Formats acceptés : JPEG, PNG et WebP.
- Taille maximale : 15 Mo.
- Vérification des premiers octets du fichier contre sa signature JPEG, PNG ou WebP déclarée, avant la copie en cache.
- Copie de la photo dans le cache privé de l’application.
- Aperçu, remplacement et retrait de la copie temporaire.
- Rédaction d’un brouillon de message en mémoire, limité à 500 points de code Unicode avec la règle partagée de `@kachima/core`.
- Nettoyage demandé de la copie cache lors du remplacement, du retrait et du démontage du composant.

Aucune photo ni aucun texte n’est transmis à l’API par ce parcours mobile.

Le contrôle de signature lit uniquement les 12 premiers octets. Il s’agit d’une vérification préliminaire de cohérence du format, pas d’un décodeur complet ni d’une garantie de sécurité.

## Limites explicites

Cette étape ne chiffre pas le message, ne le dissimule pas dans l’image et ne crée pas de lien lecteur. Le partage reste désactivé tant qu’une URL HTTPS réelle du lecteur n’est pas disponible. Le lecteur Web, le protocole cryptographique complet et la destruction sécurisée ne sont pas implémentés ici.

Le brouillon est conservé uniquement dans l’état en mémoire de l’application. La suppression d’un fichier cache ne garantit pas l’effacement physique ou sécurisé de toutes les traces.

## Installation et lancement

Depuis la racine du monorepo :

```bash
npm install
npm run typecheck --workspace=@kachima/mobile
npm run test --workspace=@kachima/mobile
npx expo start --project-dir apps/mobile
```

Le projet utilise `expo-image-picker` et `expo-file-system` aux versions recommandées pour Expo SDK 58. Le partage natif `react-native-share` nécessite un build natif de développement ; Expo Go ne fournit pas ce module. Après modification des plugins natifs, reconstruire le client Android/iOS.

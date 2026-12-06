# Application mobile KACHIMA

Application expéditeur Android/iOS basée sur React Native, Expo et TypeScript.

## Écran « Message secret prêt »

Le premier écran fonctionnel est implémenté dans `src/screens/MessageReadyScreen.tsx`.
Il accepte :
- `imageUri` : URI locale de la photo préparée ;
- `readerUrl` : URL publique HTTPS du lecteur Web ;
- `onShare` : callback du partage natif ;
- `onGoHome` : navigation de retour.

## Partage natif

Le service `src/services/shareMessage.ts` utilise `react-native-share` pour ouvrir la feuille de partage système avec le fichier image local et le lien du lecteur dans le même partage.

Le service refuse les URI qui ne sont pas des fichiers locaux `file://`, les liens non HTTPS et les types MIME qui ne sont pas des images. Il ne journalise ni le chemin de la photo ni le lien.

**Limite actuelle :** le service est prêt mais le parcours amont ne fournit pas encore de photo préparée ni d’URL réelle au composant racine. Le bouton reste donc désactivé tant que ces deux valeurs ne sont pas disponibles. Le pipeline de préparation de l’image et le lecteur Web ne sont pas implémentés dans ce lot.

## Développement

Après récupération de cette branche, installer les dépendances depuis la racine du monorepo avec `npm install`. Pour exécuter le module natif, générer/reconstruire le projet natif avec Expo Prebuild puis lancer un build de développement Android/iOS ; Expo Go ne contient pas ce module natif.

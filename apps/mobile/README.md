# Application mobile KACHIMA

Application expéditeur Android/iOS basée sur React Native, Expo et TypeScript.

## Écran « Message secret prêt »

Le premier écran fonctionnel est implémenté dans `src/screens/MessageReadyScreen.tsx`.
Il reprend le prototype V1 du dossier `design/prototypes` et accepte :
- `imageUri` : URI locale de la photo préparée ;
- `readerUrl` : URL publique du lecteur Web ;
- `onShare` : callback du futur partage natif ;
- `onGoHome` : navigation de retour.

**Limite actuelle :** le flux de préparation cryptographique et le partage natif photo + lien ne sont pas branchés. Le bouton de partage est volontairement exposé par callback et ne simule pas un envoi.

## Développement

Node.js 24 est compatible avec le socle Expo retenu. Installer les dépendances depuis la racine du monorepo avec `npm install`, puis lancer `npm run start --workspace=@kachima/mobile`.

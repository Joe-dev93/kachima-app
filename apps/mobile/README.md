# Application mobile KACHIMA

Application expéditeur Android/iOS basée sur React Native, Expo et TypeScript.

## Écran « Message secret prêt »

Le premier écran fonctionnel est implémenté dans `src/screens/MessageReadyScreen.tsx`.
Il reprend le prototype V1 du dossier `design/prototypes` et accepte :
- `imageUri` : URI locale de la photo préparée ;
- `readerUrl` : URL publique du lecteur Web (facultative tant que le domaine n’est pas configuré) ;
- `onShare` : callback du futur partage natif ;
- `onGoHome` : navigation de retour.

**Limite actuelle :** le flux de préparation cryptographique et le partage natif photo + lien ne sont pas branchés. Les boutons de partage et de retour restent désactivés tant que leurs callbacks réels ne sont pas raccordés ; aucun domaine fictif ni faux envoi n’est affiché.

## Développement

Node.js 24 est compatible avec le socle Expo retenu. Installer les dépendances depuis la racine du monorepo avec `npm install`, puis lancer `npm run start --workspace=@kachima/mobile`.

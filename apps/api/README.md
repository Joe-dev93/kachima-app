# API de sécurité KACHIMA

Service minimal de sécurité. Il applique les limites de tentatives et autorise le déverrouillage.

Règle absolue : aucune photo, aucun message en clair et aucun paquet chiffré de message ne sont reçus ou stockés par cette API.

## Tests de contrats

Les premiers tests valident les requêtes et réponses JSON contre les schémas OpenAPI, sans démarrer le serveur HTTP.

Depuis la racine du dépôt :

```powershell
npm install
npm run test:contracts
```

La couverture et les limites sont décrites dans [Tests de contrats API V1](../../docs/tests-contrats-api-v1.md).

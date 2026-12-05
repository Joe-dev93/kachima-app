# Tests de contrats API KACHIMA — V1

**Statut :** première suite automatisée de validation des schémas OpenAPI déposée ; exécution locale à confirmer.

## 1. Objectif

Vérifier que les exemples de requêtes et de réponses respectent les schémas définis dans `docs/openapi-v1.yaml`. Ces tests sont indépendants du serveur HTTP : ils ne prétendent pas démontrer que les routes Fastify fonctionnent déjà.

## 2. Couverture automatisée

Le fichier `apps/api/test/contracts/openapi.test.ts` vérifie :

- la lecture du document OpenAPI 3.1 et la présence des schémas ;
- les champs obligatoires et le rejet des propriétés inconnues ;
- le format strict du code à quatre chiffres ASCII ;
- les dates ISO 8601 / date-time et la valeur `null` lorsqu'elle est autorisée ;
- les réponses d'enregistrement et l'état initial `active` ;
- les demandes d'autorisation, sans préjuger du protocole de challenge ;
- les deux valeurs d'état d'accès prévues ;
- la preuve obligatoire de révocation et l'état `revoked` ;
- l'enveloppe commune des erreurs ;
- le rejet explicite de données qui ne doivent pas être envoyées au service, comme une photo ou un message en clair.

## 3. Exécution locale

Depuis la racine du dépôt :

```powershell
npm install
npm run test:contracts
```

Le premier `npm install` installe les outils de validation déclarés dans le workspace et génère le fichier de verrouillage local. Le fichier `package-lock.json` devra être ajouté au dépôt après vérification de l'installation.

## 4. Limites assumées

Cette suite vérifie la conformité des structures JSON aux schémas actuels. Elle ne vérifie pas encore :

- les réponses HTTP réelles de Fastify ;
- les transitions atomiques en base de données ;
- l'idempotence effective et les demandes concurrentes ;
- la limitation des tentatives et les temporisations Redis ;
- l'invalidation des autorisations lors d'une révocation ;
- la résistance aux attaques sur le code à quatre chiffres ;
- le chiffrement, la remise du secret et la stéganographie.

Ces contrôles seront ajoutés aux tests d'intégration et de sécurité après spécification des mécanismes concernés et implémentation des routes.

## 5. Prochaine étape

Après exécution locale et correction des éventuels défauts, compléter les tests d'intégration Fastify avec une base de test et un Redis de test, puis implémenter les routes selon les contrats validés. Aucun champ cryptographique opaque ne doit être interprété avant validation de son protocole.

# État de référence du projet KACHIMA

**Dernière vérification :** 5 décembre 2026  
**Branche contrôlée :** `main`  
**Dernier commit de suivi vérifié avant cette mise à jour :** `7ce6f9507a772b95f8715962fec4eb951a35c37f`  
**Dernier commit de code :** `855cffa50b7ccdaed167fd6628270cb8a11d3928`

Ce document est le point de reprise opérationnel du projet. Il doit être actualisé après chaque étape significative. Il ne remplace pas les spécifications détaillées : il indique leur statut et les preuves présentes dans le dépôt.

## 1. Règles de suivi

- Ne pas recommencer une tâche marquée **RÉALISÉE** ou **VALIDÉE** sans raison technique démontrée.
- Avant toute modification, vérifier le dépôt, le dernier commit, les fichiers concernés et les tests existants.
- Distinguer une décision validée, du code implémenté et du fonctionnement effectivement vérifié.
- Une interface TypeScript ou une route HTTP ne prouve pas que le service métier complet est opérationnel.
- Ne pas déclarer une fonctionnalité terminée si son implémentation réelle ou ses contrôles ne sont pas présents.
- Les points de sécurité explicitement ouverts restent bloqués jusqu'à spécification et validation.
- Après chaque intervention, actualiser ce document avec les fichiers modifiés, les tests exécutés, le résultat, le commit et la prochaine action exacte.

## 2. VALIDÉ — décisions produit et architecture

- KACHIMA n'est pas une messagerie. L'application prépare un message confidentiel et le partage au moyen des plateformes existantes.
- La photo, le paquet secret embarqué et le message en clair ne doivent pas être transmis au serveur.
- Le serveur minimal gère les métadonnées, les contrôles d'accès, le cycle de vie et les protections anti-abus.
- Les échanges fonctionnels API V1 sont validés : création, autorisation de lecture et révocation.
- Le cycle d'états comprend `draft`, `active`, `consumed`, `expired` et `revoked`. La première autorisation est enregistrée comme `consumed`, sans prétendre confirmer une lecture humaine.
- Le socle technique validé dans ADR-002 est React Native/Expo/TypeScript, React/TypeScript pour le lecteur Web, Node.js/Fastify pour l'API, PostgreSQL, Redis et monorepo.
- Le code à quatre chiffres n'est pas une clé cryptographique.

**Références :** `docs/architecture-fonctionnelle-v1.md`, `docs/architecture-technique-v1.md`, `docs/decisions/ADR-001-service-securite-minimal.md`, `docs/decisions/ADR-002-socle-technique.md`, `docs/api-contrats-v1.md`, `docs/architecture-cycle-de-vie-v1.md`.

## 3. RÉALISÉ — éléments présents dans le dépôt

### Socle métier partagé
- Package `@kachima/core`.
- Vocabulaire et types de message, constantes produit.
- Validation du texte (500 points de code Unicode) et validation du format du code à quatre chiffres.
- Fonction `canTransitionMessageStatus` pour les transitions métier documentées.
- Tests du package core.

**Preuves :** `packages/core/src/message.ts`, `packages/core/src/message-lifecycle.ts`, `packages/core/test/`, `docs/implementation-001-noyau-metier.md`.

### Contrats et routes API
- DTO de création, autorisation et révocation.
- Interface applicative `MessageApiServices`.
- Trois routes Fastify : `POST /v1/messages`, `POST /v1/messages/:messageReference/authorize`, `POST /v1/messages/:messageReference/revoke`.
- Validation des corps et paramètres, refus des propriétés inconnues.
- Gestion générique des erreurs HTTP et route de santé.
- Contrat OpenAPI et tests de contrat.

**Preuves :** `apps/api/src/messages/contracts.ts`, `apps/api/src/messages/routes.ts`, `apps/api/src/messages/schemas.ts`, `apps/api/src/app.ts`, `docs/openapi-v1.yaml`, `apps/api/test/messages-routes.test.ts`, `apps/api/test/contracts/openapi.test.ts`.

### Cycle de vie, repository mémoire et PostgreSQL

- Interface `MessageRepository` limitée aux métadonnées non secrètes.
- Adaptateur `InMemoryMessageRepository` : création, consultation, première autorisation, autorisations ultérieures, expiration et révocation.
- Gestion de la concurrence dans un seul processus Node.js et tests associés.
- `MessageLifecycleService` : délégation au repository avec horloge injectable, après vérification des preuves par une couche de sécurité externe.

**Limite importante :** ce service est volontairement intermédiaire. Son commentaire et son implémentation précisent qu'il ne réalise pas la vérification des credentials, l'idempotence, la gestion des grants ni la livraison du secret. Il n'implémente pas `MessageApiServices`.

- Pilote `pg` ajouté à `apps/api`.
- `PostgresMessageRepository` implémente `MessageRepository` avec insert/read et transitions conditionnelles atomiques sur PostgreSQL.
- Tests d'intégration dédiés : création, unicité, dates, 16 autorisations simultanées, expiration, état consommé après expiration, révocations concurrentes et refus d'accès après révocation.
- La connexion PostgreSQL n'est pas encore branchée dans `server.ts` ; le pool reste à créer au niveau de la composition applicative.

**Preuves :** `apps/api/src/messages/message-repository.ts`, `apps/api/src/messages/in-memory-message-repository.ts`, `apps/api/src/messages/message-lifecycle-service.ts`, `apps/api/test/in-memory-message-repository.test.ts`, `apps/api/test/message-lifecycle-service.test.ts`.

### CI
La dernière exécution de la CI vérifiée pour le HEAD précédent à l'étude de sécurité est réussie :
- Commit : `683e18cc4dbc2742a49430f6c2db958a4240e5d9`
- Run : [47515854234](https://github.com/Joe-dev93/kachima-app/actions/runs/47515854234)
- Résultat : `completed / success`.

Les CI du schéma PostgreSQL seul ont été vertes sur le commit `58c199f` : [47517943563](https://github.com/Joe-dev93/kachima-app/actions/runs/47517943563). Deux exécutions ultérieures ont révélé un défaut de délimiteur dans le bloc `DO` du test SQL ; le délimiteur explicite `$kachima# État de référence du projet KACHIMA

**Dernière vérification :** 5 décembre 2026  
**Branche contrôlée :** `main`  
**Dernier commit de suivi vérifié avant cette mise à jour :** `7ce6f9507a772b95f8715962fec4eb951a35c37f`  
**Dernier commit de code :** `855cffa50b7ccdaed167fd6628270cb8a11d3928`

Ce document est le point de reprise opérationnel du projet. Il doit être actualisé après chaque étape significative. Il ne remplace pas les spécifications détaillées : il indique leur statut et les preuves présentes dans le dépôt.

## 1. Règles de suivi

- Ne pas recommencer une tâche marquée **RÉALISÉE** ou **VALIDÉE** sans raison technique démontrée.
- Avant toute modification, vérifier le dépôt, le dernier commit, les fichiers concernés et les tests existants.
- Distinguer une décision validée, du code implémenté et du fonctionnement effectivement vérifié.
- Une interface TypeScript ou une route HTTP ne prouve pas que le service métier complet est opérationnel.
- Ne pas déclarer une fonctionnalité terminée si son implémentation réelle ou ses contrôles ne sont pas présents.
- Les points de sécurité explicitement ouverts restent bloqués jusqu'à spécification et validation.
- Après chaque intervention, actualiser ce document avec les fichiers modifiés, les tests exécutés, le résultat, le commit et la prochaine action exacte.

## 2. VALIDÉ — décisions produit et architecture

- KACHIMA n'est pas une messagerie. L'application prépare un message confidentiel et le partage au moyen des plateformes existantes.
- La photo, le paquet secret embarqué et le message en clair ne doivent pas être transmis au serveur.
- Le serveur minimal gère les métadonnées, les contrôles d'accès, le cycle de vie et les protections anti-abus.
- Les échanges fonctionnels API V1 sont validés : création, autorisation de lecture et révocation.
- Le cycle d'états comprend `draft`, `active`, `consumed`, `expired` et `revoked`. La première autorisation est enregistrée comme `consumed`, sans prétendre confirmer une lecture humaine.
- Le socle technique validé dans ADR-002 est React Native/Expo/TypeScript, React/TypeScript pour le lecteur Web, Node.js/Fastify pour l'API, PostgreSQL, Redis et monorepo.
- Le code à quatre chiffres n'est pas une clé cryptographique.

**Références :** `docs/architecture-fonctionnelle-v1.md`, `docs/architecture-technique-v1.md`, `docs/decisions/ADR-001-service-securite-minimal.md`, `docs/decisions/ADR-002-socle-technique.md`, `docs/api-contrats-v1.md`, `docs/architecture-cycle-de-vie-v1.md`.

## 3. RÉALISÉ — éléments présents dans le dépôt

### Socle métier partagé
- Package `@kachima/core`.
- Vocabulaire et types de message, constantes produit.
- Validation du texte (500 points de code Unicode) et validation du format du code à quatre chiffres.
- Fonction `canTransitionMessageStatus` pour les transitions métier documentées.
- Tests du package core.

**Preuves :** `packages/core/src/message.ts`, `packages/core/src/message-lifecycle.ts`, `packages/core/test/`, `docs/implementation-001-noyau-metier.md`.

### Contrats et routes API
- DTO de création, autorisation et révocation.
- Interface applicative `MessageApiServices`.
- Trois routes Fastify : `POST /v1/messages`, `POST /v1/messages/:messageReference/authorize`, `POST /v1/messages/:messageReference/revoke`.
- Validation des corps et paramètres, refus des propriétés inconnues.
- Gestion générique des erreurs HTTP et route de santé.
- Contrat OpenAPI et tests de contrat.

**Preuves :** `apps/api/src/messages/contracts.ts`, `apps/api/src/messages/routes.ts`, `apps/api/src/messages/schemas.ts`, `apps/api/src/app.ts`, `docs/openapi-v1.yaml`, `apps/api/test/messages-routes.test.ts`, `apps/api/test/contracts/openapi.test.ts`.

### Cycle de vie, repository mémoire et PostgreSQL

- Interface `MessageRepository` limitée aux métadonnées non secrètes.
- Adaptateur `InMemoryMessageRepository` : création, consultation, première autorisation, autorisations ultérieures, expiration et révocation.
- Gestion de la concurrence dans un seul processus Node.js et tests associés.
- `MessageLifecycleService` : délégation au repository avec horloge injectable, après vérification des preuves par une couche de sécurité externe.

**Limite importante :** ce service est volontairement intermédiaire. Son commentaire et son implémentation précisent qu'il ne réalise pas la vérification des credentials, l'idempotence, la gestion des grants ni la livraison du secret. Il n'implémente pas `MessageApiServices`.

- Pilote `pg` ajouté à `apps/api`.
- `PostgresMessageRepository` implémente `MessageRepository` avec insert/read et transitions conditionnelles atomiques sur PostgreSQL.
- Tests d'intégration dédiés : création, unicité, dates, 16 autorisations simultanées, expiration, état consommé après expiration, révocations concurrentes et refus d'accès après révocation.
- La connexion PostgreSQL n'est pas encore branchée dans `server.ts` ; le pool reste à créer au niveau de la composition applicative.

**Preuves :** `apps/api/src/messages/message-repository.ts`, `apps/api/src/messages/in-memory-message-repository.ts`, `apps/api/src/messages/message-lifecycle-service.ts`, `apps/api/test/in-memory-message-repository.test.ts`, `apps/api/test/message-lifecycle-service.test.ts`.

### CI
La dernière exécution de la CI vérifiée pour le HEAD précédent à l'étude de sécurité est réussie :
- Commit : `683e18cc4dbc2742a49430f6c2db958a4240e5d9`
- Run : [47515854234](https://github.com/Joe-dev93/kachima-app/actions/runs/47515854234)
- Résultat : `completed / success`.

 a été corrigé dans `7ce6f95`. La CI de ce correctif et celle de l'adaptateur PostgreSQL doivent être contrôlées avant de déclarer l'ensemble vert.
- Le workflow couvre les tests core, tests API, contrats OpenAPI, compilation API et vérification TypeScript.

Cette réussite confirme les contrôles exécutés par la CI ; elle ne signifie pas que les fonctions de sécurité ou la persistance de production sont achevées.

## 4. EN COURS — état réel de l'API

La structure HTTP et les contrats sont en place, mais le serveur démarré par `apps/api/src/server.ts` appelle actuellement `buildApp()` sans injecter de `MessageApiServices`. Les routes de messages ne sont donc pas montées dans le démarrage réel.

Le repository actuellement disponible est en mémoire et explicitement non durable. Il sert aux tests et au développement local, pas au stockage de production.

Il existe donc une base de code API testée, mais pas encore un service API métier complet et branché à un stockage durable.

## 5. RESTANT — travaux non réalisés ou non vérifiés

### Couche applicative de sécurité
- Implémenter les services qui réalisent réellement le contrat `MessageApiServices`.
- Définir et injecter les composants de vérification des preuves d'accès et de révocation.
- Définir la stratégie d'idempotence de création et d'autorisation, sans conserver le code brut.
- Définir le cycle de vie, l'émission, l'expiration, l'usage et l'invalidation des grants.
- Mapper les résultats métier vers les réponses et erreurs API prévues.

### Persistance et exploitation
- Finaliser la validation CI de `PostgresMessageRepository` et de ses tests d'intégration sous concurrence.
- Définir le runner d'application des migrations et le cycle de vie du pool PostgreSQL.
- Brancher ultérieurement le repository durable dans la composition applicative, une fois les services de sécurité et leurs contrats prêts.
- Définir et mettre en œuvre Redis uniquement après validation des règles de TTL, anti-abus, idempotence et autorisations temporaires.
- Définir la politique de logs, de rétention, de purge, de limitation de tentatives et de gestion des erreurs opérationnelles.

### Protocoles de sécurité volontairement mis en pause
À la demande de l'utilisateur, l'arbitrage OPAQUE / OPRF à seuil est reporté. Le dossier et les références sont conservés dans `docs/protocole-acces-deverrouillage-v1.md`. Aucun choix n'est validé pour la production.

Aucun développement improvisé ne doit être fait sur :
- le format et la protection de `protectedUnlockMaterial` ;
- la dérivation et la vérification du code à quatre chiffres ;
- le mécanisme de remise sécurisée du secret de déchiffrement ;
- le format et le rôle du `authorizationGrant` ;
- la génération, la remise et la vérification de la preuve de révocation ;
- le challenge supplémentaire pour les accès ultérieurs.

**Références :** `docs/contrats-donnees-service-securite-v1.md`, `docs/api-contrats-v1.md`, `docs/modele-persistance-v1.md`.

## 6. Prochaine action exacte

La conception de l'orchestration est consignée dans `docs/architecture-orchestration-applicative-v1.md`. La proposition de sécurité est maintenant consignée dans `docs/protocole-acces-deverrouillage-v1.md` et référencée dans l'index documentaire.

**Lot A — avancement :** les catégories d'erreurs applicatives sûres et leur traduction HTTP sont implémentées dans `apps/api/src/messages/application-errors.ts` et `apps/api/src/app.ts`. Les tests correspondants sont dans `apps/api/test/app.test.ts`. La première exécution a révélé une assertion de test incorrecte ; elle a été corrigée dans `0c5a639a6f1840d4e36023a1ce3ee78135f23866`. La CI de ce commit est réussie : [run 47510223075](https://github.com/Joe-dev93/kachima-app/actions/runs/47510223075).

**Correction après vérification du code :** l'injection HTTP existe déjà dans `buildApp(messageServices)` et `apps/api/test/messages-routes.test.ts` teste les trois délégations route → service. Ces tâches ne sont donc pas à refaire. La CI du HEAD `0b6aab1` est réussie (run `47510269282`).

**Décisions produit déjà convenues et à préserver :** code à quatre chiffres communiqué d'abord au destinataire par une plateforme existante ; partage ensuite de la photo et du lien du lecteur ; aucune installation requise côté destinataire ; affichage du message pendant 15 secondes après déchiffrement. Aucun deuxième secret long ne doit être imposé au parcours utilisateur.

**Décision de sécurité issue de la reprise :** le code brut à quatre chiffres ne doit être transmis ni à la création ni à l'autorisation. La photo seule ne doit pas permettre de tester les 10 000 codes hors ligne. Cette règle est proposée dans `docs/protocole-acces-deverrouillage-v1.md` ; elle n'est pas encore implémentée.

**Protocole d'accès/déverrouillage — mis en pause à la demande de l'utilisateur :** OPAQUE (RFC 9807) reste une candidate étudiée, non validée. Le choix entre serveur unique et OPRF à seuil, la connexion obligatoire et la politique de tentatives seront repris ultérieurement. Aucun code cryptographique, DTO ou schéma n'est modifié dans l'intervalle.

**Dernière progression API indépendante de ce protocole :** `MessageLifecycleService.createActiveMessageMetadata` produit désormais `createdAt` avec l'horloge serveur injectée. L'appelant ne peut plus fournir cette date. Un test vérifie l'horodatage et le refus d'une expiration égale à l'instant de création. Fichiers : `apps/api/src/messages/message-lifecycle-service.ts` et `apps/api/test/message-lifecycle-service.test.ts`. Commits : `ae957432ba90546fc536717ed8a963ffcefead5c`, `ed95f495a8d603503ac1a848527e97514a021cb7`.

**Persistance PostgreSQL — code réalisé, validation en cours :** migration SQL `apps/api/migrations/0001_create_messages.sql`, tests d'intégrité `apps/api/migrations/tests/0001_create_messages.test.sql`, pilote `pg` et adaptateur `apps/api/src/messages/postgres-message-repository.ts`. Les transitions de cycle de vie utilisent des `UPDATE` conditionnels atomiques ; les tests d'intégration couvrent les appels concurrents. Aucun secret ni contenu de message n'est stocké. L'adaptateur n'est pas encore branché au démarrage de l'API.

**Prochaine action exacte :** obtenir une CI verte sur le test SQL corrigé et sur les tests d'intégration PostgreSQL, corriger tout échec, puis définir le runner de migrations et le cycle de vie du pool. Ne pas brancher encore les routes au démarrage et ne pas ajouter de colonnes de vérification, OPAQUE, matériel de déverrouillage, grants, preuves de révocation ou données anti-abus. Le protocole d'accès/déverrouillage reste mis en pause.

Ne pas brancher le serveur sur le repository mémoire en production.

## 7. Journal de suivi

| Date | Événement | Référence |
|---|---|---|
| 2026-12-05 | État initial établi après audit du dépôt ; HEAD contrôlé et CI vérifiée. | `74c10b2d98820bf08a441e60b5132c659d503b23` |
| 2026-12-05 | CI des commits de suivi documentaire réussie ; conception d'orchestration et index mises à jour. | `4bb0ef0a1da6eaeba5efa2464c4bfbe2e9d651cd`, `ef00c1b32b66767ece00fc7df4d36d0e8df161fd` |
| 2026-12-05 | Première tranche Lot A : catégories d'erreurs applicatives sûres, mapping HTTP et tests ajoutés. Une assertion de test a échoué puis été corrigée ; CI finale réussie. | `e1df31296cc5d2688762c8abd3394cb49ac55018`, `92e320377b644c992db6dc767b0e8fefc5a1a95a`, `fb01282a88f52daf65880d8aee1886aa30f69381`, `0c5a639a6f1840d4e36023a1ce3ee78135f23866` |
| 2026-12-05 | Audit de continuité : injection HTTP et tests des trois routes confirmés comme déjà réalisés ; prochaine étape corrigée pour traiter la contradiction `accessCode` entre DTO/schéma et contrat API. | `0b6aab13497336cdb21ddf8a70b01d51a775e994` |
| 2026-12-05 | Proposition de spécification sécurité accès/déverrouillage ajoutée ; règles de non-transmission du PIN brut, menace hors ligne, options et décisions produit documentées. Aucune modification du code API ni des contrats effectuée. | `71464c169fc48d62756fd06daf2a7a211270c373` |
| 2026-12-05 | Correction de la spécification pour préserver le parcours déjà validé : code 4 chiffres transmis d'abord via une plateforme existante, puis photo + lien, lecteur sans installation, affichage 15 secondes ; aucun secret long supplémentaire imposé. | `bef6ad1d81f8b2a975b7320307c416918e0fba26` |
| 2026-12-05 | Étude comparative de sécurité : ajout d'une séquence candidate OPAQUE avec export_key côté client, séparation des clés, analyse des scénarios de compromission, tentatives en ligne et piste OPRF à seuil. Aucun code applicatif, DTO ou contrat API modifié. | `88de73ff9479fb099f6ca9d9c2bdf836c6de14d2` |
| 2026-12-05 | Index documentaire actualisé pour refléter la candidate OPAQUE et ses limites. | `8856cdcaf2774d6c45d1c57996b3804a077372b7` |
| 2026-12-05 | Arbitrages restant à établir précisés : compromission du serveur unique ou OPRF à seuil, connexion obligatoire, budget de tentatives et évaluation de la bibliothèque. Aucune modification du code applicatif. | `7dc64fa8f91a785081f5d834702be2ab2db35873` |
| 2026-12-05 | Protocole OPAQUE mis en pause à la demande de l'utilisateur ; reprise des travaux API indépendants. Horodatage de création désormais produit par l'horloge serveur injectée, avec test de date d'expiration à la frontière. | `ae957432ba90546fc536717ed8a963ffcefead5c`, `ed95f495a8d603503ac1a848527e97514a021cb7` |
| 2026-12-05 | Architecture d'orchestration mise à jour : sécurité reportée ; prochaine étape limitée à la migration PostgreSQL des métadonnées non secrètes. | `8dca967c5f7617948ec825d49619a78697a7e261` |
| 2026-12-05 | Migration PostgreSQL initiale ajoutée pour les seules métadonnées non secrètes, avec contraintes d'intégrité et tests SQL sur PostgreSQL en CI. | `efafc701e7c03ec394f63c9b94cf3531d04b175f`, `12ac42f9fcdf8635da5e1e17f2c606b1a8d52ab4`, `640da377a1414f8187203e7464b60ffe4070daa4`, `58c199fd91818dfc551f15f6be457da4c9ce3386` |
| 2026-12-05 | Modèle de persistance et orchestration actualisés ; migration initiale déclarée réalisée et prochaine étape définie : adaptateur PostgreSQL durable avec tests d'atomicité. | `612d138641c0acd61bcbb1a74dea58cd210895fc`, `102b4fd1fa1441c7d8c022df64bfe8c4dca68c55` |
| 2026-12-05 | Correction du délimiteur du bloc de test PostgreSQL avec un marqueur explicite `$kachima# État de référence du projet KACHIMA

**Dernière vérification :** 5 décembre 2026  
**Branche contrôlée :** `main`  
**Dernier commit de suivi vérifié avant cette mise à jour :** `7ce6f9507a772b95f8715962fec4eb951a35c37f`  
**Dernier commit de code :** `855cffa50b7ccdaed167fd6628270cb8a11d3928`

Ce document est le point de reprise opérationnel du projet. Il doit être actualisé après chaque étape significative. Il ne remplace pas les spécifications détaillées : il indique leur statut et les preuves présentes dans le dépôt.

## 1. Règles de suivi

- Ne pas recommencer une tâche marquée **RÉALISÉE** ou **VALIDÉE** sans raison technique démontrée.
- Avant toute modification, vérifier le dépôt, le dernier commit, les fichiers concernés et les tests existants.
- Distinguer une décision validée, du code implémenté et du fonctionnement effectivement vérifié.
- Une interface TypeScript ou une route HTTP ne prouve pas que le service métier complet est opérationnel.
- Ne pas déclarer une fonctionnalité terminée si son implémentation réelle ou ses contrôles ne sont pas présents.
- Les points de sécurité explicitement ouverts restent bloqués jusqu'à spécification et validation.
- Après chaque intervention, actualiser ce document avec les fichiers modifiés, les tests exécutés, le résultat, le commit et la prochaine action exacte.

## 2. VALIDÉ — décisions produit et architecture

- KACHIMA n'est pas une messagerie. L'application prépare un message confidentiel et le partage au moyen des plateformes existantes.
- La photo, le paquet secret embarqué et le message en clair ne doivent pas être transmis au serveur.
- Le serveur minimal gère les métadonnées, les contrôles d'accès, le cycle de vie et les protections anti-abus.
- Les échanges fonctionnels API V1 sont validés : création, autorisation de lecture et révocation.
- Le cycle d'états comprend `draft`, `active`, `consumed`, `expired` et `revoked`. La première autorisation est enregistrée comme `consumed`, sans prétendre confirmer une lecture humaine.
- Le socle technique validé dans ADR-002 est React Native/Expo/TypeScript, React/TypeScript pour le lecteur Web, Node.js/Fastify pour l'API, PostgreSQL, Redis et monorepo.
- Le code à quatre chiffres n'est pas une clé cryptographique.

**Références :** `docs/architecture-fonctionnelle-v1.md`, `docs/architecture-technique-v1.md`, `docs/decisions/ADR-001-service-securite-minimal.md`, `docs/decisions/ADR-002-socle-technique.md`, `docs/api-contrats-v1.md`, `docs/architecture-cycle-de-vie-v1.md`.

## 3. RÉALISÉ — éléments présents dans le dépôt

### Socle métier partagé
- Package `@kachima/core`.
- Vocabulaire et types de message, constantes produit.
- Validation du texte (500 points de code Unicode) et validation du format du code à quatre chiffres.
- Fonction `canTransitionMessageStatus` pour les transitions métier documentées.
- Tests du package core.

**Preuves :** `packages/core/src/message.ts`, `packages/core/src/message-lifecycle.ts`, `packages/core/test/`, `docs/implementation-001-noyau-metier.md`.

### Contrats et routes API
- DTO de création, autorisation et révocation.
- Interface applicative `MessageApiServices`.
- Trois routes Fastify : `POST /v1/messages`, `POST /v1/messages/:messageReference/authorize`, `POST /v1/messages/:messageReference/revoke`.
- Validation des corps et paramètres, refus des propriétés inconnues.
- Gestion générique des erreurs HTTP et route de santé.
- Contrat OpenAPI et tests de contrat.

**Preuves :** `apps/api/src/messages/contracts.ts`, `apps/api/src/messages/routes.ts`, `apps/api/src/messages/schemas.ts`, `apps/api/src/app.ts`, `docs/openapi-v1.yaml`, `apps/api/test/messages-routes.test.ts`, `apps/api/test/contracts/openapi.test.ts`.

### Cycle de vie, repository mémoire et PostgreSQL

- Interface `MessageRepository` limitée aux métadonnées non secrètes.
- Adaptateur `InMemoryMessageRepository` : création, consultation, première autorisation, autorisations ultérieures, expiration et révocation.
- Gestion de la concurrence dans un seul processus Node.js et tests associés.
- `MessageLifecycleService` : délégation au repository avec horloge injectable, après vérification des preuves par une couche de sécurité externe.

**Limite importante :** ce service est volontairement intermédiaire. Son commentaire et son implémentation précisent qu'il ne réalise pas la vérification des credentials, l'idempotence, la gestion des grants ni la livraison du secret. Il n'implémente pas `MessageApiServices`.

- Pilote `pg` ajouté à `apps/api`.
- `PostgresMessageRepository` implémente `MessageRepository` avec insert/read et transitions conditionnelles atomiques sur PostgreSQL.
- Tests d'intégration dédiés : création, unicité, dates, 16 autorisations simultanées, expiration, état consommé après expiration, révocations concurrentes et refus d'accès après révocation.
- La connexion PostgreSQL n'est pas encore branchée dans `server.ts` ; le pool reste à créer au niveau de la composition applicative.

**Preuves :** `apps/api/src/messages/message-repository.ts`, `apps/api/src/messages/in-memory-message-repository.ts`, `apps/api/src/messages/message-lifecycle-service.ts`, `apps/api/test/in-memory-message-repository.test.ts`, `apps/api/test/message-lifecycle-service.test.ts`.

### CI
La dernière exécution de la CI vérifiée pour le HEAD précédent à l'étude de sécurité est réussie :
- Commit : `683e18cc4dbc2742a49430f6c2db958a4240e5d9`
- Run : [47515854234](https://github.com/Joe-dev93/kachima-app/actions/runs/47515854234)
- Résultat : `completed / success`.

Les CI du schéma PostgreSQL seul ont été vertes sur le commit `58c199f` : [47517943563](https://github.com/Joe-dev93/kachima-app/actions/runs/47517943563). Deux exécutions ultérieures ont révélé un défaut de délimiteur dans le bloc `DO` du test SQL ; le délimiteur explicite `$kachima# État de référence du projet KACHIMA

**Dernière vérification :** 5 décembre 2026  
**Branche contrôlée :** `main`  
**Dernier commit de suivi vérifié avant cette mise à jour :** `7ce6f9507a772b95f8715962fec4eb951a35c37f`  
**Dernier commit de code :** `855cffa50b7ccdaed167fd6628270cb8a11d3928`

Ce document est le point de reprise opérationnel du projet. Il doit être actualisé après chaque étape significative. Il ne remplace pas les spécifications détaillées : il indique leur statut et les preuves présentes dans le dépôt.

## 1. Règles de suivi

- Ne pas recommencer une tâche marquée **RÉALISÉE** ou **VALIDÉE** sans raison technique démontrée.
- Avant toute modification, vérifier le dépôt, le dernier commit, les fichiers concernés et les tests existants.
- Distinguer une décision validée, du code implémenté et du fonctionnement effectivement vérifié.
- Une interface TypeScript ou une route HTTP ne prouve pas que le service métier complet est opérationnel.
- Ne pas déclarer une fonctionnalité terminée si son implémentation réelle ou ses contrôles ne sont pas présents.
- Les points de sécurité explicitement ouverts restent bloqués jusqu'à spécification et validation.
- Après chaque intervention, actualiser ce document avec les fichiers modifiés, les tests exécutés, le résultat, le commit et la prochaine action exacte.

## 2. VALIDÉ — décisions produit et architecture

- KACHIMA n'est pas une messagerie. L'application prépare un message confidentiel et le partage au moyen des plateformes existantes.
- La photo, le paquet secret embarqué et le message en clair ne doivent pas être transmis au serveur.
- Le serveur minimal gère les métadonnées, les contrôles d'accès, le cycle de vie et les protections anti-abus.
- Les échanges fonctionnels API V1 sont validés : création, autorisation de lecture et révocation.
- Le cycle d'états comprend `draft`, `active`, `consumed`, `expired` et `revoked`. La première autorisation est enregistrée comme `consumed`, sans prétendre confirmer une lecture humaine.
- Le socle technique validé dans ADR-002 est React Native/Expo/TypeScript, React/TypeScript pour le lecteur Web, Node.js/Fastify pour l'API, PostgreSQL, Redis et monorepo.
- Le code à quatre chiffres n'est pas une clé cryptographique.

**Références :** `docs/architecture-fonctionnelle-v1.md`, `docs/architecture-technique-v1.md`, `docs/decisions/ADR-001-service-securite-minimal.md`, `docs/decisions/ADR-002-socle-technique.md`, `docs/api-contrats-v1.md`, `docs/architecture-cycle-de-vie-v1.md`.

## 3. RÉALISÉ — éléments présents dans le dépôt

### Socle métier partagé
- Package `@kachima/core`.
- Vocabulaire et types de message, constantes produit.
- Validation du texte (500 points de code Unicode) et validation du format du code à quatre chiffres.
- Fonction `canTransitionMessageStatus` pour les transitions métier documentées.
- Tests du package core.

**Preuves :** `packages/core/src/message.ts`, `packages/core/src/message-lifecycle.ts`, `packages/core/test/`, `docs/implementation-001-noyau-metier.md`.

### Contrats et routes API
- DTO de création, autorisation et révocation.
- Interface applicative `MessageApiServices`.
- Trois routes Fastify : `POST /v1/messages`, `POST /v1/messages/:messageReference/authorize`, `POST /v1/messages/:messageReference/revoke`.
- Validation des corps et paramètres, refus des propriétés inconnues.
- Gestion générique des erreurs HTTP et route de santé.
- Contrat OpenAPI et tests de contrat.

**Preuves :** `apps/api/src/messages/contracts.ts`, `apps/api/src/messages/routes.ts`, `apps/api/src/messages/schemas.ts`, `apps/api/src/app.ts`, `docs/openapi-v1.yaml`, `apps/api/test/messages-routes.test.ts`, `apps/api/test/contracts/openapi.test.ts`.

### Cycle de vie, repository mémoire et PostgreSQL

- Interface `MessageRepository` limitée aux métadonnées non secrètes.
- Adaptateur `InMemoryMessageRepository` : création, consultation, première autorisation, autorisations ultérieures, expiration et révocation.
- Gestion de la concurrence dans un seul processus Node.js et tests associés.
- `MessageLifecycleService` : délégation au repository avec horloge injectable, après vérification des preuves par une couche de sécurité externe.

**Limite importante :** ce service est volontairement intermédiaire. Son commentaire et son implémentation précisent qu'il ne réalise pas la vérification des credentials, l'idempotence, la gestion des grants ni la livraison du secret. Il n'implémente pas `MessageApiServices`.

- Pilote `pg` ajouté à `apps/api`.
- `PostgresMessageRepository` implémente `MessageRepository` avec insert/read et transitions conditionnelles atomiques sur PostgreSQL.
- Tests d'intégration dédiés : création, unicité, dates, 16 autorisations simultanées, expiration, état consommé après expiration, révocations concurrentes et refus d'accès après révocation.
- La connexion PostgreSQL n'est pas encore branchée dans `server.ts` ; le pool reste à créer au niveau de la composition applicative.

**Preuves :** `apps/api/src/messages/message-repository.ts`, `apps/api/src/messages/in-memory-message-repository.ts`, `apps/api/src/messages/message-lifecycle-service.ts`, `apps/api/test/in-memory-message-repository.test.ts`, `apps/api/test/message-lifecycle-service.test.ts`.

### CI
La dernière exécution de la CI vérifiée pour le HEAD précédent à l'étude de sécurité est réussie :
- Commit : `683e18cc4dbc2742a49430f6c2db958a4240e5d9`
- Run : [47515854234](https://github.com/Joe-dev93/kachima-app/actions/runs/47515854234)
- Résultat : `completed / success`.

 a été corrigé dans `7ce6f95`. La CI de ce correctif et celle de l'adaptateur PostgreSQL doivent être contrôlées avant de déclarer l'ensemble vert.
- Le workflow couvre les tests core, tests API, contrats OpenAPI, compilation API et vérification TypeScript.

Cette réussite confirme les contrôles exécutés par la CI ; elle ne signifie pas que les fonctions de sécurité ou la persistance de production sont achevées.

## 4. EN COURS — état réel de l'API

La structure HTTP et les contrats sont en place, mais le serveur démarré par `apps/api/src/server.ts` appelle actuellement `buildApp()` sans injecter de `MessageApiServices`. Les routes de messages ne sont donc pas montées dans le démarrage réel.

Le repository actuellement disponible est en mémoire et explicitement non durable. Il sert aux tests et au développement local, pas au stockage de production.

Il existe donc une base de code API testée, mais pas encore un service API métier complet et branché à un stockage durable.

## 5. RESTANT — travaux non réalisés ou non vérifiés

### Couche applicative de sécurité
- Implémenter les services qui réalisent réellement le contrat `MessageApiServices`.
- Définir et injecter les composants de vérification des preuves d'accès et de révocation.
- Définir la stratégie d'idempotence de création et d'autorisation, sans conserver le code brut.
- Définir le cycle de vie, l'émission, l'expiration, l'usage et l'invalidation des grants.
- Mapper les résultats métier vers les réponses et erreurs API prévues.

### Persistance et exploitation
- Finaliser la validation CI de `PostgresMessageRepository` et de ses tests d'intégration sous concurrence.
- Définir le runner d'application des migrations et le cycle de vie du pool PostgreSQL.
- Brancher ultérieurement le repository durable dans la composition applicative, une fois les services de sécurité et leurs contrats prêts.
- Définir et mettre en œuvre Redis uniquement après validation des règles de TTL, anti-abus, idempotence et autorisations temporaires.
- Définir la politique de logs, de rétention, de purge, de limitation de tentatives et de gestion des erreurs opérationnelles.

### Protocoles de sécurité volontairement mis en pause
À la demande de l'utilisateur, l'arbitrage OPAQUE / OPRF à seuil est reporté. Le dossier et les références sont conservés dans `docs/protocole-acces-deverrouillage-v1.md`. Aucun choix n'est validé pour la production.

Aucun développement improvisé ne doit être fait sur :
- le format et la protection de `protectedUnlockMaterial` ;
- la dérivation et la vérification du code à quatre chiffres ;
- le mécanisme de remise sécurisée du secret de déchiffrement ;
- le format et le rôle du `authorizationGrant` ;
- la génération, la remise et la vérification de la preuve de révocation ;
- le challenge supplémentaire pour les accès ultérieurs.

**Références :** `docs/contrats-donnees-service-securite-v1.md`, `docs/api-contrats-v1.md`, `docs/modele-persistance-v1.md`.

## 6. Prochaine action exacte

La conception de l'orchestration est consignée dans `docs/architecture-orchestration-applicative-v1.md`. La proposition de sécurité est maintenant consignée dans `docs/protocole-acces-deverrouillage-v1.md` et référencée dans l'index documentaire.

**Lot A — avancement :** les catégories d'erreurs applicatives sûres et leur traduction HTTP sont implémentées dans `apps/api/src/messages/application-errors.ts` et `apps/api/src/app.ts`. Les tests correspondants sont dans `apps/api/test/app.test.ts`. La première exécution a révélé une assertion de test incorrecte ; elle a été corrigée dans `0c5a639a6f1840d4e36023a1ce3ee78135f23866`. La CI de ce commit est réussie : [run 47510223075](https://github.com/Joe-dev93/kachima-app/actions/runs/47510223075).

**Correction après vérification du code :** l'injection HTTP existe déjà dans `buildApp(messageServices)` et `apps/api/test/messages-routes.test.ts` teste les trois délégations route → service. Ces tâches ne sont donc pas à refaire. La CI du HEAD `0b6aab1` est réussie (run `47510269282`).

**Décisions produit déjà convenues et à préserver :** code à quatre chiffres communiqué d'abord au destinataire par une plateforme existante ; partage ensuite de la photo et du lien du lecteur ; aucune installation requise côté destinataire ; affichage du message pendant 15 secondes après déchiffrement. Aucun deuxième secret long ne doit être imposé au parcours utilisateur.

**Décision de sécurité issue de la reprise :** le code brut à quatre chiffres ne doit être transmis ni à la création ni à l'autorisation. La photo seule ne doit pas permettre de tester les 10 000 codes hors ligne. Cette règle est proposée dans `docs/protocole-acces-deverrouillage-v1.md` ; elle n'est pas encore implémentée.

**Protocole d'accès/déverrouillage — mis en pause à la demande de l'utilisateur :** OPAQUE (RFC 9807) reste une candidate étudiée, non validée. Le choix entre serveur unique et OPRF à seuil, la connexion obligatoire et la politique de tentatives seront repris ultérieurement. Aucun code cryptographique, DTO ou schéma n'est modifié dans l'intervalle.

**Dernière progression API indépendante de ce protocole :** `MessageLifecycleService.createActiveMessageMetadata` produit désormais `createdAt` avec l'horloge serveur injectée. L'appelant ne peut plus fournir cette date. Un test vérifie l'horodatage et le refus d'une expiration égale à l'instant de création. Fichiers : `apps/api/src/messages/message-lifecycle-service.ts` et `apps/api/test/message-lifecycle-service.test.ts`. Commits : `ae957432ba90546fc536717ed8a963ffcefead5c`, `ed95f495a8d603503ac1a848527e97514a021cb7`.

**Persistance PostgreSQL — code réalisé, validation en cours :** migration SQL `apps/api/migrations/0001_create_messages.sql`, tests d'intégrité `apps/api/migrations/tests/0001_create_messages.test.sql`, pilote `pg` et adaptateur `apps/api/src/messages/postgres-message-repository.ts`. Les transitions de cycle de vie utilisent des `UPDATE` conditionnels atomiques ; les tests d'intégration couvrent les appels concurrents. Aucun secret ni contenu de message n'est stocké. L'adaptateur n'est pas encore branché au démarrage de l'API.

**Prochaine action exacte :** obtenir une CI verte sur le test SQL corrigé et sur les tests d'intégration PostgreSQL, corriger tout échec, puis définir le runner de migrations et le cycle de vie du pool. Ne pas brancher encore les routes au démarrage et ne pas ajouter de colonnes de vérification, OPAQUE, matériel de déverrouillage, grants, preuves de révocation ou données anti-abus. Le protocole d'accès/déverrouillage reste mis en pause.

Ne pas brancher le serveur sur le repository mémoire en production.

## 7. Journal de suivi

| Date | Événement | Référence |
|---|---|---|
| 2026-12-05 | État initial établi après audit du dépôt ; HEAD contrôlé et CI vérifiée. | `74c10b2d98820bf08a441e60b5132c659d503b23` |
| 2026-12-05 | CI des commits de suivi documentaire réussie ; conception d'orchestration et index mises à jour. | `4bb0ef0a1da6eaeba5efa2464c4bfbe2e9d651cd`, `ef00c1b32b66767ece00fc7df4d36d0e8df161fd` |
| 2026-12-05 | Première tranche Lot A : catégories d'erreurs applicatives sûres, mapping HTTP et tests ajoutés. Une assertion de test a échoué puis été corrigée ; CI finale réussie. | `e1df31296cc5d2688762c8abd3394cb49ac55018`, `92e320377b644c992db6dc767b0e8fefc5a1a95a`, `fb01282a88f52daf65880d8aee1886aa30f69381`, `0c5a639a6f1840d4e36023a1ce3ee78135f23866` |
| 2026-12-05 | Audit de continuité : injection HTTP et tests des trois routes confirmés comme déjà réalisés ; prochaine étape corrigée pour traiter la contradiction `accessCode` entre DTO/schéma et contrat API. | `0b6aab13497336cdb21ddf8a70b01d51a775e994` |
| 2026-12-05 | Proposition de spécification sécurité accès/déverrouillage ajoutée ; règles de non-transmission du PIN brut, menace hors ligne, options et décisions produit documentées. Aucune modification du code API ni des contrats effectuée. | `71464c169fc48d62756fd06daf2a7a211270c373` |
| 2026-12-05 | Correction de la spécification pour préserver le parcours déjà validé : code 4 chiffres transmis d'abord via une plateforme existante, puis photo + lien, lecteur sans installation, affichage 15 secondes ; aucun secret long supplémentaire imposé. | `bef6ad1d81f8b2a975b7320307c416918e0fba26` |
| 2026-12-05 | Étude comparative de sécurité : ajout d'une séquence candidate OPAQUE avec export_key côté client, séparation des clés, analyse des scénarios de compromission, tentatives en ligne et piste OPRF à seuil. Aucun code applicatif, DTO ou contrat API modifié. | `88de73ff9479fb099f6ca9d9c2bdf836c6de14d2` |
| 2026-12-05 | Index documentaire actualisé pour refléter la candidate OPAQUE et ses limites. | `8856cdcaf2774d6c45d1c57996b3804a077372b7` |
| 2026-12-05 | Arbitrages restant à établir précisés : compromission du serveur unique ou OPRF à seuil, connexion obligatoire, budget de tentatives et évaluation de la bibliothèque. Aucune modification du code applicatif. | `7dc64fa8f91a785081f5d834702be2ab2db35873` |
| 2026-12-05 | Protocole OPAQUE mis en pause à la demande de l'utilisateur ; reprise des travaux API indépendants. Horodatage de création désormais produit par l'horloge serveur injectée, avec test de date d'expiration à la frontière. | `ae957432ba90546fc536717ed8a963ffcefead5c`, `ed95f495a8d603503ac1a848527e97514a021cb7` |
| 2026-12-05 | Architecture d'orchestration mise à jour : sécurité reportée ; prochaine étape limitée à la migration PostgreSQL des métadonnées non secrètes. | `8dca967c5f7617948ec825d49619a78697a7e261` |
| 2026-12-05 | Migration PostgreSQL initiale ajoutée pour les seules métadonnées non secrètes, avec contraintes d'intégrité et tests SQL sur PostgreSQL en CI. | `efafc701e7c03ec394f63c9b94cf3531d04b175f`, `12ac42f9fcdf8635da5e1e17f2c606b1a8d52ab4`, `640da377a1414f8187203e7464b60ffe4070daa4`, `58c199fd91818dfc551f15f6be457da4c9ce3386` |
| 2026-12-05 | Modèle de persistance et orchestration actualisés ; migration initiale déclarée réalisée et prochaine étape définie : adaptateur PostgreSQL durable avec tests d'atomicité. | `612d138641c0acd61bcbb1a74dea58cd210895fc`, `102b4fd1fa1441c7d8c022df64bfe8c4dca68c55` |
. | `7ce6f9507a772b95f8715962fec4eb951a35c37f` |
| 2026-12-05 | Pilote `pg`, adaptateur PostgreSQL atomique et tests d'intégration de concurrence ajoutés ; validation CI en cours. | `27a13e21227081c7c8548cc8d8e64b99fa448f92`, `301676613f134b9e0dafcd50e7cbb0753f8f528a`, `6b759ebabc2227f3ea32d13758e07b7b74f62895`, `9e75ed01bf55c6d7382a1bcd485e7ad707157a61`, `855cffa50b7ccdaed167fd6628270cb8a11d3928` |

À chaque mise à jour, ajouter une ligne indiquant le commit et le résultat des vérifications.
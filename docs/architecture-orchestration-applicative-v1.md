# Orchestration applicative de l'API KACHIMA — V1

**Statut :** conception de l'orchestration établie à partir du code existant ; aucun protocole cryptographique nouveau n'est défini ici.  
**Base auditée initialement :** commit `947c4b385f07dda1d4d6f67a95f4f5590a2f16e2` sur `main`. Inventaire des ports actualisé sur `0ce726917c4ef3a32425798a2ac0661cd4de281f` dans [ports-applicatifs-v1.md](ports-applicatifs-v1.md).

## 1. Objet et limites

Ce document décrit comment les trois opérations API doivent être coordonnées entre les routes Fastify, les services applicatifs, les contrôles de sécurité et le repository.

Il ne redéfinit pas les contrats HTTP V1 déjà validés. Il ne spécifie pas non plus :
- la dérivation ou la vérification cryptographique du code à quatre chiffres ;
- le format ou la protection de `protectedUnlockMaterial` ;
- la remise du secret de déchiffrement ;
- le format et les droits d'un `authorizationGrant` ;
- la génération et la vérification de la preuve de révocation ;
- les seuils et fenêtres anti-abus.

Aucun composant factice ou mécanisme de sécurité temporaire ne doit être introduit pour faire fonctionner artificiellement les routes.

## 2. Éléments existants à réutiliser

Les éléments suivants existent déjà et ne doivent pas être réécrits :
- `MessageApiServices` : contrat applicatif consommé par les routes.
- `MessageLifecycleService` : délégation des transitions au repository après vérification des preuves.
- `MessageRepository` : frontière de persistance des seules métadonnées non secrètes.
- `InMemoryMessageRepository` : adaptateur de test/local non durable.
- `registerMessageRoutes` : trois routes HTTP et validation des schémas.
- Tests des routes, du repository mémoire, du cycle de vie et OpenAPI.

La classe `MessageLifecycleService` n'implémente pas `MessageApiServices` et le précise volontairement. Elle ne constitue donc pas l'orchestrateur complet.

## 3. Responsabilités et frontières

| Composant | Responsabilité | État |
|---|---|---|
| Routes Fastify | Validation HTTP, extraction des entrées, appel du service, statut HTTP | Réalisé |
| `MessageApiServices` | Contrat des trois opérations applicatives | Réalisé |
| Orchestrateur applicatif | Coordonne les opérations, dépendances et résultats | À implémenter après définition des ports |
| `MessageLifecycleService` | Applique les transitions via le repository après preuve vérifiée | Réalisé comme composant intermédiaire |
| `MessageRepository` | Persistance et transitions atomiques des métadonnées | Interface réalisée |
| Adaptateur PostgreSQL | Persistance durable, contraintes et atomicité inter-processus | Réalisé et testé sur PostgreSQL réel |
| Vérification des preuves | Vérification du code et de la preuve de révocation | Bloquée par spécification sécurité |
| Gestion des grants | Création, durée, usage et invalidation des autorisations | Bloquée par protocole |
| Idempotence | Répétition sûre des demandes de création et d'autorisation | À spécifier ; ne pas coder par comparaison naïve |
| Anti-abus | Compteurs, fenêtres, blocages et règles de déblocage | À spécifier avant Redis |

## 4. Orchestration attendue par opération

### 4.1 Création — `POST /v1/messages`

Entrée déjà définie par le contrat :
- `clientRequestId` ;
- `accessCode` ;
- `protectedUnlockMaterial` ;
- `expiresAt` facultatif.

Séquence cible :
1. Recevoir une entrée validée par Fastify.
2. Contrôler les règles temporelles et métier de la date d'expiration.
3. Traiter `clientRequestId` selon une règle d'idempotence sûre et documentée.
4. Préparer les éléments de vérification et de protection nécessaires sans conserver le code brut.
5. Générer la référence opaque côté serveur.
6. Persister atomiquement les métadonnées et les éléments protégés autorisés.
7. Retourner la réponse contractuelle, y compris une preuve de révocation uniquement si le protocole retenu l'exige et la définit.

Bloqué avant implémentation complète :
- la préparation du vérificateur du code ;
- le format, la protection et le stockage de `protectedUnlockMaterial` ;
- la stratégie d'idempotence et la comparaison sûre des répétitions ;
- la génération et la remise de la preuve de révocation ;
- le schéma de persistance nécessaire à ces éléments.

Point à ne pas masquer : le contrat actuel comporte `accessCode` dans la requête de création, tandis que le flux d'autorisation le demande également. La sémantique exacte de l'enregistrement et de la vérification doit rester conforme au protocole de sécurité à valider ; aucune interprétation supplémentaire n'est ajoutée ici.

### 4.2 Autorisation — `POST /v1/messages/:messageReference/authorize`

Entrée déjà définie :
- référence dans le chemin ;
- `readRequestId` ;
- `accessCode` ;
- `challengeResponse` facultatif/réservé.

Séquence cible :
1. Recevoir une entrée validée.
2. Appliquer la règle d'idempotence de `readRequestId`.
3. Appliquer les contrôles anti-abus avant toute vérification sensible.
4. Vérifier la preuve d'accès avec le mécanisme de sécurité validé.
5. Vérifier l'état et l'expiration du message.
6. Enregistrer atomiquement la première autorisation ou l'accès ultérieur selon le protocole approuvé.
7. Émettre ou retrouver l'autorisation temporaire idempotente.
8. Retourner la réponse contractuelle sans exposer de clé ou secret non prévu.

Bloqué avant implémentation complète :
- vérification sûre du code et protection contre les essais hors ligne ;
- règles anti-abus et stockage temporaire ;
- comportement de rejeu et idempotence de `readRequestId` ;
- protocole des accès ultérieurs et du challenge ;
- format, durée, portée, usage et invalidation du grant ;
- relation exacte entre grant et remise du matériel nécessaire au déchiffrement local.

### 4.3 Révocation — `POST /v1/messages/:messageReference/revoke`

Entrée déjà définie :
- référence dans le chemin ;
- `revocationCredential`.

Séquence cible :
1. Recevoir une entrée validée.
2. Vérifier la preuve de révocation sans la journaliser ni la persister en clair.
3. Appliquer atomiquement la transition autorisée via le repository.
4. Invalider les grants et autorisations encore utilisables selon le protocole retenu.
5. Retourner la réponse contractuelle avec un comportement idempotent défini.

Bloqué avant implémentation complète :
- génération, remise, format et vérification de la preuve ;
- stockage éventuel d'un vérificateur ;
- définition du comportement exact d'une répétition ;
- invalidation cohérente des autorisations en présence de PostgreSQL et Redis.

## 5. Règles d'architecture à respecter

1. Les routes Fastify ne contiennent aucune logique cryptographique ou de persistance.
2. Les services applicatifs ne manipulent pas directement Fastify.
3. Les secrets bruts ne franchissent jamais la frontière du repository de métadonnées.
4. Le repository ne décide pas si une preuve est valide ; il applique les transitions après autorisation de la couche applicative.
5. Les transitions critiques doivent être atomiques dans l'adaptateur PostgreSQL, y compris entre plusieurs processus.
6. Les réponses d'échec d'autorisation restent génériques conformément au contrat.
7. Les erreurs internes ne doivent exposer ni valeur d'entrée sensible, ni détails cryptographiques.
8. Aucun grant ne doit être retourné tant que son sémantique et son protocole de consommation ne sont pas définis.
9. L'absence de service applicatif réel au démarrage ne doit pas être contournée par un faux service ou par l'adaptateur mémoire en production.

## 6. Découpage de réalisation

### Lot A — Préparation indépendante des protocoles sensibles
- **Réalisé :** types d'erreurs applicatives internes limités à des catégories sûres : `ACCESS_DENIED`, `CONFLICT`, `RATE_LIMITED`.
- **Réalisé :** traduction HTTP de ces catégories en `401`, `409` et `429`, avec réponse d'accès générique qui ne révèle pas la cause précise.
- **Réalisé :** tests Fastify vérifiant les statuts, codes de réponse et l'absence de fuite de détails dans le refus d'accès.
- **Réalisé avant ce lot :** injection des services à la frontière HTTP par `buildApp(messageServices)` ; les routes reçoivent explicitement `MessageApiServices`.
- **Réalisé avant ce lot :** test d'intégration HTTP des trois opérations avec services injectés dans `apps/api/test/messages-routes.test.ts`. Ces tests valident le câblage route → service, pas la sécurité métier.
- **Réalisé :** les erreurs applicatives sûres et leur traduction HTTP sont testées.
- **À faire :** concevoir les ports et la composition de l'orchestrateur métier réel. Ne pas dupliquer l'injection HTTP existante ni créer des implémentations factices.
- **À faire :** compléter les tests structurels au niveau de ce nouvel orchestrateur, une fois ses responsabilités et ports définis.
- **Réalisé :** `MessageLifecycleService.createActiveMessageMetadata` attribue maintenant `createdAt` depuis l'horloge serveur injectée ; l'appelant ne peut plus fournir cette date. Le repository refuse une expiration qui n'est pas strictement postérieure à cette heure. Un test vérifie l'horodatage serveur et le rejet d'une expiration à la frontière.

### Lot B — Après spécification et validation des protocoles
- Implémenter les adaptateurs de vérification des preuves.
- Implémenter idempotence, anti-abus et gestion des grants selon les contrats approuvés.
- Implémenter les opérations applicatives complètes et leurs tests de sécurité.

### Lot C — Persistance durable
- **Réalisé en code :** `PostgresMessageRepository` implémente `MessageRepository` sur le pilote `pg`. Les transitions active→consumed, active→expired et active→revoked utilisent des `UPDATE` conditionnels atomiques, sans vérificateur ni secret.
- Migration PostgreSQL `apps/api/migrations/0001_create_messages.sql` et tests d'intégrité exécutés en CI sur PostgreSQL réel.
- Tests d'intégration de l'adaptateur dans `apps/api/test/postgres-message-repository.test.ts`, dont 16 autorisations concurrentes et deux révocations concurrentes ; CI `47518377150` réussie.
- Ajouter Redis pour les données temporaires dont les TTL et sémantiques ont été décidés.
- Brancher les services réels au démarrage seulement lorsque leurs dépendances obligatoires sont disponibles.

## 7. Critères d'acceptation avant branchement du serveur

- Les trois méthodes de `MessageApiServices` sont implémentées par un service applicatif réel.
- Aucun secret brut n'est transmis au repository ou aux logs.
- Les erreurs métier sont traduites conformément aux contrats et ne révèlent pas l'existence d'un message lors d'un refus d'accès.
- Idempotence, anti-abus, expiration, concurrence, révocation et grants disposent de tests adaptés.
- Le stockage de production est durable et atomique.
- Le serveur ne démarre pas avec des dépendances de sécurité manquantes ou simulées.

## 8. Prochaine action exacte

L'injection HTTP et les tests route → service existent déjà ; ils sont considérés comme réalisés et ne doivent pas être recommencés.

**Protocole d'accès et de déverrouillage : mis en pause à la demande de l'utilisateur.** L'étude OPAQUE et l'arbitrage du modèle de menace sont conservés dans `docs/protocole-acces-deverrouillage-v1.md` pour reprise ultérieure. Aucun choix cryptographique n'est validé pour la production et aucun code cryptographique ne doit être ajouté pendant cette pause.

**Travail indépendant réalisé pendant cette pause :** la date de création des métadonnées est désormais produite par l'horloge serveur injectée dans `MessageLifecycleService`, et non fournie par l'appelant. Le test couvre également le refus d'une expiration égale à l'instant de création.

**Migration PostgreSQL initiale réalisée :** table `messages` limitée aux métadonnées non secrètes, avec contraintes d'unicité, de dates et de cohérence des états. Les tests SQL sont exécutés contre PostgreSQL dans la CI. Références : `apps/api/migrations/0001_create_messages.sql` et `apps/api/migrations/tests/0001_create_messages.test.sql`.

**Adaptateur PostgreSQL réalisé et validé en CI :** `PostgresMessageRepository` implémente `MessageRepository` sur `pg`. Les transitions de cycle de vie reposent sur des `UPDATE` conditionnels atomiques. Les tests PostgreSQL réels couvrent création, unicité, expiration, état consommé, 16 autorisations concurrentes, révocations concurrentes et refus d'accès après révocation. CI verte : run `47518377150`.

**Configuration PostgreSQL et runner de migrations réalisés :** `apps/api/src/db/database.ts` valide `DATABASE_URL`, bornes du pool et TLS (certificat vérifié en production), et impose un callback de gestion des erreurs des clients inactifs. `apps/api/src/db/migrate.ts` sérialise les migrations avec un verrou consultatif, applique chaque fichier dans une transaction et vérifie l'empreinte SHA-256 des migrations déjà appliquées. La CI exécute le runner deux fois pour vérifier son idempotence. Guide : `docs/exploitation-postgresql-v1.md`.

**Composition du serveur et arrêt gracieux — réalisés :**
- `apps/api/src/runtime.ts` définit un propriétaire unique des ressources HTTP et PostgreSQL.
- `ApiRuntime.close()` ferme Fastify avant le pool, tente les deux fermetures même si la première échoue et partage la même promesse pour les appels concurrents ou répétés.
- Les handlers `SIGINT` et `SIGTERM` déclenchent cet arrêt sans appeler directement `process.exit()`. Une erreur de fermeture positionne `process.exitCode = 1`.
- `server.ts` crée un seul pool, vérifie la disponibilité PostgreSQL avant d'ouvrir le port et ferme les ressources si le démarrage échoue. Les migrations restent explicites et ne sont pas lancées par le serveur.
- Les tests `apps/api/test/runtime.test.ts` couvrent l'ordre de fermeture, l'idempotence, les échecs simples et doubles, les signaux et le retrait des handlers.

Cette composition ne branche toujours pas `PostgresMessageRepository` aux routes. `buildApp()` reste sans faux `MessageApiServices`; aucune route métier n'est activée par ce lot. Le repository mémoire reste réservé aux tests et au développement local.

Le désaccord documentaire sur la présence de `accessCode` dans la création reste noté et reporté avec le chantier sécurité ; ne pas corriger unilatéralement les DTO, schémas ou contrats API.

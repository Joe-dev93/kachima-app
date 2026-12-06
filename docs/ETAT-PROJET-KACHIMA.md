# État de référence du projet KACHIMA

**Dernière vérification :** 6 décembre 2026  
**Branche :** `main`  
**Dernier commit de code :** `96d19216f2b45017e74b0546f3b812507c1a1e1d` — gestion du cas où un signal d'arrêt arrive pendant la vérification initiale de PostgreSQL.  
**Dernier commit documentaire :** `6b6e0cbe9e387027b4628fb442cd2e981b9d007d` — état du projet actualisé après l'inventaire des ports applicatifs.  
**CI du commit de code :** [47521782818](https://github.com/Joe-dev93/kachima-app/actions/runs/47521782818) — réussite complète : tests métier, PostgreSQL, API, OpenAPI, build et TypeScript. La première compilation avait détecté une incompatibilité de type sur `process.exitCode`, corrigée avant cette exécution verte (`cf7f85f`, `d212473`). Le lot documentaire actuel n'a pas modifié le code.

Ce document est le point de reprise opérationnel. Il prévaut sur les anciens résumés de progression lorsque ceux-ci contredisent l'état vérifié du dépôt.

## 1. Règles de continuité

- Ne pas recommencer une tâche marquée réalisée ou validée sans défaut démontré.
- Avant chaque modification, vérifier le HEAD, ce document, les fichiers et les tests existants.
- Distinguer décision produit, code écrit et comportement effectivement vérifié.
- Ne pas annoncer une fonctionnalité complète si elle n'est pas branchée et testée dans son contexte réel.
- Ne pas modifier un contrat validé ni reprendre un chantier de sécurité mis en pause sans raison et accord explicites.
- Après chaque lot, actualiser ce document et indiquer la prochaine action exacte.

## 2. Décisions produit et architecture validées

- KACHIMA n'est pas une messagerie. Le partage utilise les plateformes existantes (WhatsApp, Telegram, X, TikTok, etc.).
- L'expéditeur génère un code confidentiel de quatre chiffres et le transmet d'abord au destinataire par une plateforme existante.
- Le destinataire mémorise ce code. L'expéditeur partage ensuite la photo contenant le paquet chiffré et le lien du lecteur KACHIMA.
- Le destinataire ouvre le lecteur Web sans installer l'application. Après déchiffrement, le message s'affiche 15 secondes puis disparaît de l'interface.
- Aucun deuxième secret long ne doit être imposé au parcours utilisateur.
- La photo, le paquet secret embarqué et le message en clair ne doivent pas être transmis au serveur.
- Le serveur gère uniquement les métadonnées autorisées, les contrôles d'accès, le cycle de vie et les protections anti-abus.
- Le code à quatre chiffres n'est pas une clé cryptographique.
- Stack validée dans ADR-002 : React Native/Expo/TypeScript, React/TypeScript pour le lecteur Web, Node/Fastify, PostgreSQL, Redis et monorepo.

## 3. Éléments réalisés et présents dans le dépôt

### Socle métier et API
- Package `@kachima/core`, types, validations métier et transitions du cycle de vie.
- DTO et trois routes Fastify : création, autorisation et révocation.
- Interface `MessageApiServices`, schémas de validation, gestion générique des erreurs HTTP et contrat OpenAPI.
- `buildApp(messageServices?)` permet l'injection des services dans les tests. Le serveur réel n'injecte volontairement pas encore de services métier incomplets.

### Cycle de vie et persistance PostgreSQL
- `MessageRepository` limité aux métadonnées non secrètes.
- `InMemoryMessageRepository` pour tests et développement local.
- `MessageLifecycleService` intermédiaire : horodatage de création produit par l'horloge serveur injectée ; aucune vérification de secret ou gestion de grant n'est improvisée.
- Migration `apps/api/migrations/0001_create_messages.sql` : table `messages` limitée aux métadonnées non secrètes.
- Adaptateur `PostgresMessageRepository` sur le pilote `pg`. Les transitions sont des `UPDATE` conditionnels atomiques.
- Tests PostgreSQL réels : création, unicité, dates, 16 autorisations concurrentes, expiration, état consommé après expiration, révocations concurrentes et refus d'accès après révocation.

### Configuration et migrations
- `apps/api/src/db/database.ts` : validation de `DATABASE_URL`, paramètres bornés du pool, TLS vérifié en production, refus des paramètres TLS dans la query string de l'URL et callback obligatoire pour les erreurs des clients inactifs.
- `server.ts` crée un seul pool PostgreSQL après validation de configuration. Il vérifie la disponibilité de la base (`SELECT 1`) avant d'ouvrir le port HTTP. Le pool n'est pas injecté dans les routes métier.
- `apps/api/src/db/migrate.ts` : runner de migrations ordonnées, verrou consultatif PostgreSQL, transaction par migration, table `schema_migrations`, empreinte SHA-256 et refus des migrations inconnues ou modifiées.
- Commande : `npm run db:migrate --workspace=@kachima/api`.
- La CI lance le runner deux fois pour vérifier l'idempotence, puis exécute les tests d'intégrité SQL.

**Guide d'exploitation :** `docs/exploitation-postgresql-v1.md`.

## 4. Vérifications CI

- Adaptateur PostgreSQL et tests d'intégration : [run 47518377150](https://github.com/Joe-dev93/kachima-app/actions/runs/47518377150) — réussite.
- Configuration du pool, runner de migrations, idempotence, tests API, contrats, build et TypeScript : [run 47520671556](https://github.com/Joe-dev93/kachima-app/actions/runs/47520671556) — réussite.
- Le runner de migrations a été exécuté deux fois sur le même PostgreSQL CI ; la seconde exécution n'a pas réappliqué la migration.
- Le correctif du contrôle de TLS en production est couvert par la CI réussie du commit de code `236a685`, puis le contrôle d'empreinte SHA-256 par le commit `1de23f5`.

La réussite de la CI ne signifie pas que les services métier, la sécurité de déverrouillage ou le démarrage de production sont terminés.

## 5. Limites actuelles

- `server.ts` appelle toujours `buildApp()` sans `MessageApiServices` ; les routes métier ne sont donc pas activées au démarrage réel.
- Le pool PostgreSQL est créé au démarrage, vérifié, puis détenu par `ApiRuntime`. Il n'est pas encore utilisé par les routes métier.
- Le service applicatif complet n'implémente pas encore `MessageApiServices`.
- Les protocoles de vérification, de révocation et de remise sécurisée du secret ne sont pas validés.
- Redis, la politique de logs, la rétention, la purge, les limites d'essais et l'idempotence restent à spécifier.

## 6. Sécurité volontairement mise en pause

À la demande de l'utilisateur, l'étude OPAQUE / OPRF à seuil est reportée. OPAQUE demeure une piste étudiée, pas un protocole validé pour la production.

Ne pas improviser ni coder :
- la dérivation ou la vérification du code à quatre chiffres ;
- le format et la protection de `protectedUnlockMaterial` ;
- la remise sécurisée du secret de déchiffrement ;
- le format et l'usage de `authorizationGrant` ;
- la preuve et la vérification de révocation ;
- le challenge supplémentaire pour les accès ultérieurs.

Le code brut à quatre chiffres ne doit pas être transmis à l'API. La photo seule ne doit pas permettre de tester les 10 000 codes hors ligne. Ces exigences sont documentées, mais leur protocole reste non arbitré. Ne pas modifier les DTO, schémas ou contrats API unilatéralement.

## 7. Prochaine action exacte

**Lot terminé : composition du serveur et arrêt gracieux.** `apps/api/src/runtime.ts` possède l'application Fastify et le pool PostgreSQL ; `close()` ferme Fastify puis le pool, tente les deux opérations en cas d'erreur et partage une promesse unique. Les signaux `SIGINT` et `SIGTERM` déclenchent l'arrêt sans `process.exit()` ; les handlers sont retirés après fermeture complète. Un signal reçu pendant la vérification initiale de PostgreSQL n'est pas compté à tort comme un échec de démarrage. `server.ts` vérifie PostgreSQL avant d'écouter et ferme les ressources si le démarrage échoue. Tests dans `apps/api/test/runtime.test.ts`.

**Prochaine action : définir les ports applicatifs nécessaires à la construction de `MessageApiServices`**, en séparant strictement les responsabilités métier des mécanismes de sécurité encore en pause. Nous commencerons par inventorier les dépendances requises par création, autorisation et révocation, puis définir uniquement les interfaces dont les contrats sont indépendants des choix cryptographiques. Aucun adaptateur de sécurité factice ne sera ajouté. Le repository PostgreSQL reste hors des routes tant que les services complets ne sont pas définis.

## 8. Journal de suivi récent

| Date | Réalisation | Référence |
|---|---|---|
| 2026-12-05 | Horodatage serveur de création dans `MessageLifecycleService`. | `ae957432`, `ed95f495` |
| 2026-12-05 | Migration PostgreSQL initiale des seules métadonnées et tests SQL CI. | `efafc701`, `58c199f`, `640da377` |
| 2026-12-05 | Adaptateur `PostgresMessageRepository`, transitions atomiques et tests de concurrence. | `855cffa`, CI `47518377150` |
| 2026-12-05 | Configuration du pool, runner de migrations versionnées, verrou consultatif, transactions et tests de configuration. | `2ec5d334`, `0b4259b5`, `939cfefb`, `b4609b85`, `236a6852` |
| 2026-12-05 | CI : migrations appliquées deux fois, tests SQL/API/OpenAPI, build et TypeScript réussis. | `1de23f5`, CI `47520671556` |
| 2026-12-05 | Documentation d'exploitation PostgreSQL ajoutée et indexée. | `c0212118`, `00918ec7`, `4a396efa`, `003f4ee5` |
| 2026-12-05 | Runtime API, fermeture Fastify puis PostgreSQL, signaux d'arrêt, contrôle de disponibilité DB et tests d'idempotence/erreurs. | `a673cc6`, `3611ab0`, `2080df1`, `cf7f85f`, `d212473`, `6078c23`, `96d1921` |
| 2026-12-06 | Audit des dépendances applicatives ; inventaire des ports existants et différés, sans abstraction redondante ni interface de sécurité prématurée. | `e877aab`, `2dca8b6`, `1ab33d4`, `6b6e0cb` |

À chaque étape, compléter ce journal avec le commit et le résultat CI exact.

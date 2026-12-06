# État de référence du projet KACHIMA

**Dernière vérification :** 6 décembre 2026  
**Branche :** `main`  
**Dernier commit de code de l'API :** `96d19216f2b45017e74b0546f3b812507c1a1e1d` — gestion du cas où un signal d'arrêt arrive pendant la vérification initiale de PostgreSQL.  
**Dernier commit du banc d'essai sécurité :** `c54a7e1f5e52b37534baf645461aec685c39455a` — test d'intégration OPAQUE à seuil 2-sur-3 et vérification PIN quatre chiffres.  
**Commit de l'inventaire des ports :** `e877aab9c3cec67985dcc52416be1ec27a6cf3c1` — audit et classification des dépendances applicatives.  
**CI du commit de code :** [47521782818](https://github.com/Joe-dev93/kachima-app/actions/runs/47521782818) — réussite complète : tests métier, PostgreSQL, API, OpenAPI, build et TypeScript. La première compilation avait détecté une incompatibilité de type sur `process.exitCode`, corrigée avant cette exécution verte (`cf7f85f`, `d212473`). Le lot documentaire actuel n'a pas modifié le code.

Ce document est le point de reprise opérationnel. Il prévaut sur les anciens résumés de progression lorsque ceux-ci contredisent l'état vérifié du dépôt.

## 1. Règles de continuité

- Ne pas recommencer une tâche marquée réalisée ou validée sans défaut démontré.
- Avant chaque modification, vérifier le HEAD, ce document, les fichiers et les tests existants.
- Distinguer décision produit, code écrit et comportement effectivement vérifié.
- Ne pas annoncer une fonctionnalité complète si elle n'est pas branchée et testée dans son contexte réel.
- Ne pas modifier un contrat validé sans raison démontrée. Un chantier explicitement rouvert par l'utilisateur redevient prioritaire et doit être mené jusqu'à validation, tests et documentation.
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
- Banc cryptographique isolé `security-lab/toprf` : tests des évaluations TOPRF avec 2 parts sur 3, 3 parts sur 3 et une seule part insuffisante.
- Banc cryptographique isolé `security-lab/dkg` : cérémonie DKG 2-sur-3, cohérence de la clé publique de groupe et validation du registre des parts publiques. Les participants restent simulés dans un seul processus ; aucune intégration TOPRF/OPAQUE n'est encore réalisée.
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
- Bancs d'essai TOPRF et DKG (Go), contrôles `go mod tidy -diff`, dépendances verrouillées et suite TypeScript/PostgreSQL : [run 47625482429](https://github.com/Joe-dev93/kachima-app/actions/runs/47625482429) — réussite complète.
- Le correctif du contrôle de TLS en production est couvert par la CI réussie du commit de code `236a685`, puis le contrôle d'empreinte SHA-256 par le commit `1de23f5`.

La réussite de la CI ne signifie pas que les services métier, l'intégration OPAQUE/TOPRF, la sécurité de déverrouillage ou le démarrage de production sont terminés.

## 5. Limites actuelles

- `server.ts` appelle toujours `buildApp()` sans `MessageApiServices` ; les routes métier ne sont donc pas activées au démarrage réel.
- Le pool PostgreSQL est créé au démarrage, vérifié, puis détenu par `ApiRuntime`. Il n'est pas encore utilisé par les routes métier.
- Le service applicatif complet n'implémente pas encore `MessageApiServices`.
- Les protocoles de vérification, de révocation et de remise sécurisée du secret ne sont pas validés.
- Redis, la politique de logs, la rétention, la purge, les limites d'essais et l'idempotence restent à spécifier.

## 6. Sécurité et protocole d'accès — chantier rouvert

Le chantier de sécurité a été **explicitement rouvert par l'utilisateur le 6 décembre 2026**. L'ancienne consigne de mise en pause ne s'applique plus.

- Le code brut à quatre chiffres ne doit jamais être transmis à l'API, stocké ou journalisé.
- La photo seule ne doit pas permettre de tester les 10 000 codes hors ligne.
- Le parcours produit reste inchangé : un seul code de quatre chiffres, communiqué séparément ; aucun deuxième secret long.
- OPAQUE (RFC 9807) reste une candidate, mais OPAQUE seul ne protège pas contre une compromission complète du serveur unique.
- La primitive TOPRF 2-sur-3 a été testée avec un partage de clé centralisé de test ; une cérémonie DKG 2-sur-3 est également testée séparément. L'intégration des parts DKG à TOPRF puis à OPAQUE reste à démontrer.
- Une piste intégrée `libopaque` / `liboprf` / `opaque-store` a été identifiée ; elle est à évaluer pour conformité RFC 9807, fonctions seuil, licences, maintenance et audit.
- L'étude porte maintenant sur OPAQUE combiné à une OPRF à seuil (TOPRF/TOPPSS), sans considérer cette composition comme validée avant prototype et revue.
- Le document de travail est `docs/protocole-acces-deverrouillage-v1.md`. Il contient le modèle de menace, les options, la revue initiale des bibliothèques et les tests obligatoires du prototype.
- Les DTO et schémas actuels contiennent encore `accessCode` : ils sont incompatibles avec la règle de sécurité cible et doivent être corrigés de façon coordonnée après validation du protocole. Les routes ne doivent pas être activées avant ce correctif.
- Ne pas brancher `MessageApiServices` ni `PostgresMessageRepository` aux routes avant que les preuves d'accès, grants, révocation, idempotence et anti-abus soient spécifiés et testés.

## 7. Prochaine action exacte

**Lots terminés :** audit des ports applicatifs ; tests isolés TOPRF et DKG ; compilation et tests standards libopaque/liboprf ; vecteur réel 1 RFC 9807 ; test d'intégration OPAQUE à seuil 2-sur-3 avec PIN de quatre chiffres. Ces tests sont acquis et ne sont pas à refaire.

**CI complète :** [run 47628081264](https://github.com/Joe-dev93/kachima-app/actions/runs/47628081264) — réussite sur TypeScript, PostgreSQL, TOPRF, DKG, libopaque/liboprf et OPAQUE-Store.

**Résultat vérifié :** deux serveurs sur trois suffisent à récupérer la donnée protégée ; un seul ne suffit pas ; un mauvais code est refusé ; une tentative erronée n'empêche pas une lecture correcte ultérieure ; le PIN de test n'apparaît pas dans les journaux.

**Limite importante :** le test de référence utilise TP-DKG piloté par le client. Il valide le flux OPAQUE/export_key, mais ne valide pas encore le modèle de génération des parts retenu pour la production. Le blob utilisé est un artefact de test stocké par OPAQUE-Store ; KACHIMA doit placer l'enveloppe de la clé de contenu dans la photo.

**Lot en cours :** remplacer le tiers de confiance client par un DKG distribué côté serveurs. STP-DKG refuse 2-sur-3 ; son scénario 5/2 segfault au démarrage des pairs, alors que le test amont 9/4 passe. La cause du crash doit être isolée avant adoption.

**Prochaine tâche concrète :** isoler le segfault STP-DKG 5/2 ou sélectionner un scénario amont qui passe (9/4 est testé par la suite existante), puis intégrer les parts au callback `keygen` de libopaque. Si le produit exige 2-sur-3, évaluer un autre DKG plutôt que de contourner cette contrainte. Aucun raccordement à l'API tant que la génération distribuée, l'enveloppe locale et la persistance protégée ne sont pas validées.

**Risque résiduel à traiter :** un PIN de quatre chiffres n'offre que 10 000 possibilités. La compromission d'un nombre suffisant de parts serveur et des enregistrements associés peut permettre une recherche hors ligne. Cette limite doit être explicitement intégrée au modèle de menace ; aucun secret utilisateur supplémentaire n'est ajouté au parcours.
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
| 2026-12-06 | Réouverture explicite du chantier sécurité ; revue RFC 9807, TOPPSS et bibliothèques OPAQUE/TOPRF. | `docs/protocole-acces-deverrouillage-v1.md` |
| 2026-12-06 | Banc d'essai TOPRF 2-sur-3, 3-sur-3 et 1-sur-3 ; dépendances Go verrouillées. | `security-lab/toprf/` |
| 2026-12-06 | Banc d'essai DKG 2-sur-3 ; parts cohérentes et registre public validé ; laboratoires séparés après incompatibilité `ecc` ; CI complète réussie. | `security-lab/dkg/`, CI `47625482429` |
| 2026-12-06 | Identification de la piste intégrée libopaque/liboprf/opaque-store ; revue RFC 9807, wrappers, maintenance, licences et audit à effectuer. | `docs/protocole-acces-deverrouillage-v1.md` |
| 2026-12-06 | Build et tests liboprf/libopaque ; vecteur RFC 9807 n°1 ; test OPAQUE à seuil 2-sur-3 avec PIN de quatre chiffres, mauvais code, seuil insuffisant et contrôle des journaux ; CI complète réussie après retrait de la sonde STP-DKG 5/2 défaillante des contrôles obligatoires. | `security-lab/libopaque/`, CI `47628081264` |
| 2026-12-06 | Limite de test documentée : le TP-DKG de référence est piloté par le client ; DKG distribué côté serveurs requis avant adoption. | `docs/protocole-acces-deverrouillage-v1.md` |
| 2026-12-06 | Sonde STP-DKG 5/2 : validation initiale acceptée, puis segfault du binaire amont au démarrage des pairs ; étape retirée des contrôles obligatoires, cause à isoler. | CI `47627926843`, `security-lab/libopaque/README.md` |
| 2026-12-06 | CI complète redevenue verte ; tests OPAQUE-Store 2-sur-3 de référence, OPAQUE standard, vecteur RFC 9807 n°1, TOPRF, DKG 9/4 amont et PostgreSQL/API réussis. | CI `47628081264` |

À chaque étape, compléter ce journal avec le commit et le résultat CI exact.

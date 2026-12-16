# État de référence du projet KACHIMA

**Dernière vérification :** 10 décembre 2026 — après fusion des PR #39, #43, #54 et #55 ; HEAD `2838c884d82d324b401cad1b12bfa02e30ed8fe1`  
**Branche :** `main`  
**Dernier commit de code de l'API :** `96d19216f2b45017e74b0546f3b812507c1a1e1d` — gestion du cas où un signal d'arrêt arrive pendant la vérification initiale de PostgreSQL.  
**Dernier commit du banc d'essai sécurité :** `c54a7e1f5e52b37534baf645461aec685c39455a` — test d'intégration OPAQUE à seuil 2-sur-3 et vérification PIN quatre chiffres.  
**Commit de l'inventaire des ports :** `e877aab9c3cec67985dcc52416be1ec27a6cf3c1` — audit et classification des dépendances applicatives.  
**CI récente :** la CI post-fusion de la PR #39 [48500491264](https://github.com/Joe-dev93/kachima-app/actions/runs/48500491264) a réussi sur les quatre jobs (TypeScript, TOPRF, DKG et OPAQUE C).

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
- Socle historique ADR-002 : React Native/Expo/TypeScript, React/TypeScript pour le lecteur Web, Node/Fastify, PostgreSQL, Redis et monorepo. La cible Android a depuis été explicitement migrée vers Kotlin + Jetpack Compose par ADR-003 et la PR #43 ; ne pas présenter Expo comme la cible Android finale.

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

## 7. Sécurité et protocole — prochaine action du chantier

**Lots terminés :** audit des ports applicatifs ; tests isolés TOPRF et DKG ; compilation et tests standards libopaque/liboprf ; vecteur réel 1 RFC 9807 ; test d'intégration OPAQUE à seuil 2-sur-3 avec PIN de quatre chiffres. Ces tests sont acquis et ne sont pas à refaire.

**CI complète de référence :** [run post-fusion 47629016994](https://github.com/Joe-dev93/kachima-app/actions/runs/47629016994) — réussite complète après fusion de la correction du harnais STP-DKG ; TypeScript, TOPRF, DKG, liboprf/libopaque, OPAQUE-Store et test KACHIMA sont verts. La CI de validation de la PR est également verte : [run 47628629695](https://github.com/Joe-dev93/kachima-app/actions/runs/47628629695).

**Résultat OPAQUE de référence :** deux serveurs sur trois suffisent à récupérer la donnée protégée ; un seul ne suffit pas ; un mauvais code est refusé ; une tentative erronée n'empêche pas une lecture correcte ultérieure ; le PIN de test n'apparaît pas dans les journaux. Ce test conserve toutefois le TP-DKG piloté par le client et ne valide pas le modèle de génération des parts de production. Le blob utilisé est un artefact de test stocké par OPAQUE-Store ; KACHIMA doit placer localement l'enveloppe de la clé de contenu dans la photo.

**Lot terminé — fiabilisation du harnais STP-DKG 5/2 :** le premier lancement 5/2 avec la limite de pile par défaut de la CI se terminait par un segfault (code 139), même après l'initialisation des états du harnais. Le test a ensuite été relancé avec `ulimit -s 1966000`, la même limite que celle utilisée par le test amont 9/4. Il a atteint le marqueur de succès du harnais (`ewige blumenkraft!!5!`) sans cheater détecté. La correction est intégrée dans `.github/workflows/ci.yml` par la PR [#2](https://github.com/Joe-dev93/kachima-app/pull/2). Cela confirme le problème de limite de pile du banc d'essai dans le runner CI ; ce n'est pas une validation de sécurité ou de déploiement du protocole en production.

**Limite de portée :** le programme amont STP-DKG testé simule le coordonnateur STP et les cinq pairs dans un seul processus, avec un transport réseau en mémoire. Le succès 5/2 valide ce scénario de laboratoire et ce paramétrage d'exécution uniquement. Il ne prouve pas encore le fonctionnement entre cinq serveurs indépendants, les hypothèses de confiance envers le STP, ni la résistance aux pannes et aux collusions. Le STP-DKG épinglé refuse toujours 2-sur-3 (`t >= 2` et `n >= 2*t+1`).

**Prochaine tâche concrète :** construire un banc d'intégration isolé dans lequel les parts DKG sont détenues séparément par les serveurs et où aucun client ne joue le rôle de tiers de confiance pour générer la clé OPRF. Étudier d'abord le rôle de coordination et les hypothèses de confiance du STP ; puis connecter le scalaire de `share[0]` au callback `keygen` de `opaque_CreateRegistrationResponse_core`. La part auxiliaire `zero` de 3hashTDH doit être générée séparément, avec un index correspondant à celui de la part DKG ; elle ne doit pas être confondue avec `share[1]`, qui sert au contrôle VSS. Le même seuil devra être testé à l'inscription et à l'authentification, avec refus sous le seuil et sans reconstruction de la clé complète côté client. Le partage de zéro, le transport des messages et la génération/rotation des parts restent à spécifier et à auditer. Si trois nœuds avec seuil 2-sur-3 sont une exigence produit, il faudra retenir un DKG compatible plutôt que contourner la contrainte de cette bibliothèque. Aucun raccordement à l'API tant que ce banc, l'enveloppe locale et la persistance protégée ne sont pas validés.

**Risque résiduel à traiter :** un PIN de quatre chiffres n'offre que 10 000 possibilités. La compromission d'un nombre suffisant de parts serveur et des enregistrements associés peut permettre une recherche hors ligne. Cette limite doit être explicitement intégrée au modèle de menace ; aucun secret utilisateur supplémentaire n'est ajouté au parcours.
## 8. Applications mobiles et lecteur Web — état vérifié au 9 décembre 2026

### PR et commits fusionnés sur `main`

Les lots ci-dessous sont réalisés. Ils ne doivent pas être recommencés sans défaut concret reproduit.

- **PR #9** — sélection de photo et brouillon local : fusionnée le 7 décembre, squash `68d4aced2f2283143bb879c837c236ea37d9b13d`.
- **PR #10** — mise à jour des actions GitHub vers les versions récentes : fusionnée le 8 décembre, squash `88cde0a4bd89ca6a9ea35ab93523b28d3b20ebac`.
- **PR #11** — déclenchement du build Android sur push vers `main` : fusionnée le 8 décembre, squash `92faaa86080e36314ebaffa253f2380c131f8bf0`.
- **PR #12** — inclusion du bundle JavaScript dans l'APK debug autonome et correction des imports Metro : fusionnée le 8 décembre, squash `5d6d640abe3b1fe8da902b80e131415967e01ade`.
- **PR #13** — fondation du lecteur Web destinataire : fusionnée le 8 décembre, squash `68169465ce09514330a6471d75829cbc5a7feb7b`.
- **PR #14** — synchronisation documentaire du statut projet : fusionnée, sans modification de fonctionnalité.
- **PR #15** — un lien lecteur avec une référence invalide ne permet plus de sélectionner une photo : fusionnée.
- **PR #17** — limite de texte partagée de 500 points de code Unicode, sans couper les paires de substitution : fusionnée, squash `3c93a7fd30b1cbd89df1933441036a3c0aab2495`.
- **PR #18** — nettoyage best-effort d'une copie photo partielle en cache si la copie échoue : fusionnée, squash `79184798f09e128b206ba91edebe53d19940222a`.
- **PR #19** — contrôle de la signature binaire JPEG/PNG/WebP avant aperçu dans le lecteur, gestion des validations asynchrones obsolètes et améliorations d'accessibilité : fusionnée le 9 décembre, squash `f31fbbe962a7aa6be37ace1dd0dcde49a73b96f5`.
- **PR #21** — annulation des sélections photo asynchrones obsolètes dans l'application mobile ; nettoyage best-effort d'une copie terminée après annulation ; correction du scanner de journaux PIN pour distinguer une valeur entière d'une sous-chaîne dans un identifiant hexadécimal : fusionnée le 9 décembre, squash `1266bf55020d497559ce62c29518e9b93f3bdc8a`.
- **PR #25** — aperçu local temporaire de 15 secondes dans le lecteur Web, compte à rebours accessible et retrait de l'aperçu à l'expiration : fusionnée le 9 décembre, squash `5df99fc3b9a8e21b347ad003757f35c4eeca9b62`.
- **PR #27** — amélioration de l'accessibilité du champ de texte et du compteur de 500 points de code Unicode, annonces aux lecteurs d'écran et états accessibles des boutons : fusionnée le 9 décembre, squash `bf8c51c7f5fc95892c26dbcfa1f81065cbc4990c`.
- **PR #29** — clarification du brouillon mobile : le texte est explicitement présenté comme local et non chiffré ; le partage reste désactivé tant qu'une véritable URL HTTPS de lecteur n'existe pas. Fusionnée le 9 décembre, squash `b5fd3e928ca51df2c5148a264abc5af4b414afdf`.
- **PR #30** — annulation logique des validations asynchrones d'image devenues obsolètes dans le lecteur Web ; tests couvrant nouvelle sélection, retrait et démontage. Fusionnée le 9 décembre, squash `0d7304984bcab2dffe915fd8deec813d960b65b0`.
- **PR #32** — contrôle des signatures JPEG/PNG/WebP sur les 12 premiers octets du fichier mobile avant copie dans le cache ; tests des signatures valides, MIME incohérents et limites de taille. Fusionnée le 9 décembre, squash `12350ee7c7587b3b86c8f882bfbf37a750d3769d`.

La CI de la PR #30, run [48265800175](https://github.com/Joe-dev93/kachima-app/actions/runs/48265800175), et la CI post-fusion de `main`, run [48272654335](https://github.com/Joe-dev93/kachima-app/actions/runs/48272654335), ont réussi sur les quatre jobs. La CI de la PR #32, run [48273494551](https://github.com/Joe-dev93/kachima-app/actions/runs/48273494551), a réussi sur les quatre jobs (TypeScript/tests applicatifs, OPAQUE, TOPRF, DKG).

La CI de la PR #19, run [48258228392](https://github.com/Joe-dev93/kachima-app/actions/runs/48258228392), a réussi sur les quatre jobs. La PR #20 de synchronisation documentaire a également réussi sa CI avant fusion. La PR #21, run [48260041597](https://github.com/Joe-dev93/kachima-app/actions/runs/48260041597), a réussi sur les quatre jobs après correction d'un faux positif dans le contrôle des journaux OPAQUE. La CI post-fusion de `main`, run [48261065386](https://github.com/Joe-dev93/kachima-app/actions/runs/48261065386), est verte sur les quatre jobs.

### Application Android expéditeur — réalisé

Le code présent dans `apps/mobile` comprend :

- sélection d'une photo depuis la photothèque ;
- validation du type MIME et de la taille JPEG, PNG ou WebP, limite 15 Mo ;
- vérification des 12 premiers octets contre la signature JPEG/PNG/WebP déclarée avant la copie en cache ; cette vérification de format ne remplace pas un décodeur d'image complet ;
- copie locale dans le cache privé de l'application et aperçu ;
- remplacement et retrait de la photo, avec tentative de nettoyage du cache ;
- annulation des opérations de sélection en attente au retrait de la photo ou au démontage de l'application ; les résultats asynchrones obsolètes ne peuvent plus rétablir une photo retirée ;
- brouillon de texte conservé en mémoire, limité à 500 points de code Unicode via `@kachima/core` ;
- compteur annoncé aux lecteurs d'écran, aide vocale sur la limite Unicode et états accessibles des boutons ; aucun `maxLength` UTF-16 natif n'est utilisé afin de préserver les emoji ;
- service de partage natif et conteneur de l'écran « Message secret prêt ».

Le parcours de sélection et le brouillon local sont raccordés à `App.tsx`. La photo et le texte ne sont pas envoyés à l'API par ce parcours.

**Limite fonctionnelle restante :** le partage natif attend une véritable URL HTTPS du lecteur. Aucune URL de message réel n'est encore produite ; le bouton de partage ne constitue donc pas encore un parcours expéditeur-destinataire opérationnel. Le message n'est pas encore chiffré ni embarqué dans l'image. Le nettoyage du cache ne garantit pas un effacement physique sécurisé.

### Lecteur Web destinataire — fondation réalisée

Le workspace `apps/reader` contient maintenant :

- une application React + TypeScript compilée avec Vite ;
- la route `/read/:messageReference` et la validation de forme de la référence ;
- la sélection locale d'une image JPEG, PNG ou WebP de 15 Mo maximum ;
- la vérification de la signature binaire du fichier avant de créer l'aperçu, en plus du MIME annoncé par le navigateur ;
- l'annulation logique des validations asynchrones devenues obsolètes lors de sélections rapides ou du retrait ;
- la révocation de l'URL locale d'aperçu au changement ou démontage ;
- des tests des signatures prises en charge, des MIME falsifiés et des métadonnées invalides ;
- un aperçu local simulé de 15 secondes, avec compte à rebours accessible ; à l'expiration, l'image est retirée de l'interface et l'URL objet locale est révoquée.

La vérification de signature est un contrôle préliminaire de format : elle ne remplace pas un parseur d'image complet et n'est pas une fonction cryptographique. La photo choisie reste locale au navigateur à cette étape.

Cette fondation ne constitue **pas encore** un lecteur de message fonctionnel : elle ne vérifie aucun code, ne demande aucune autorisation API, ne transporte ni n'extrait de paquet chiffré et ne déchiffre aucun contenu. L'aperçu de 15 secondes est une simulation UI sur une image locale, pas l'affichage d'un message secret. Le retrait de l'aperçu et la révocation de l'URL objet ne garantissent pas l'effacement de la mémoire. Aucun code n'est demandé.

### APK Android et vérification sur téléphone

Le workflow Android est configuré pour se déclencher sur les pushes vers `main` lorsque les chemins mobile/core concernés changent. Le build Android de la PR #32, run [48273494526](https://github.com/Joe-dev93/kachima-app/actions/runs/48273494526), est en cours de compilation ; l'artefact sera vérifié avant de le déclarer disponible. Le build précédent, run [48265960114](https://github.com/Joe-dev93/kachima-app/actions/runs/48265960114), avait publié `kachima-android-debug` (~49,9 Mo) sur le commit `b5fd3e928ca51df2c5148a264abc5af4b414afdf`. Le build Android sur le commit fusionné PR #21 a réussi : run [48261065509](https://github.com/Joe-dev93/kachima-app/actions/runs/48261065509). Il a publié l'artefact `kachima-android-debug` d'environ 49,9 Mo, disponible jusqu'au 23 décembre 2026. C'est le build de `main` sur le commit `1266bf55020d497559ce62c29518e9b93f3bdc8a`, après annulation des sélections photo obsolètes et correction du scanner PIN OPAQUE.

L'utilisateur a déjà installé un APK antérieur sur son téléphone Android et confirmé que l'application s'ouvrait correctement. La PR #19 ne modifie que le lecteur Web ; elle ne nécessite donc pas de nouvel APK Android. Le build du commit #18 est le dernier APK vérifié, mais il ne contient pas les changements du lecteur Web.

### PR #5 — branche historique à ne pas fusionner en bloc

La PR [#5](https://github.com/Joe-dev93/kachima-app/pull/5) reste une branche historique divergente. La dernière comparaison vérifiée avec `main` indiquait 23 commits en avance et 13 en retard. Ses fichiers mobiles sont dépassés par les implémentations fusionnées depuis. Ne pas fusionner cette branche en bloc, ne pas refaire son travail et ne pas écraser les versions récentes. Une éventuelle récupération doit se limiter à des changements encore uniques, comparés fichier par fichier.

### Prochain travail réel — sans refaire les fondations

Poursuivre les lots non liés à une décision cryptographique en améliorant les parcours expéditeur et lecteur, avec tests et documentation à chaque étape. Le raccordement du partage natif reste bloqué par l'absence d'une véritable URL de message.

Le chantier de sécurité reste distinct et bloquant pour le parcours complet : le document `docs/protocole-acces-deverrouillage-v1.md` est une proposition, pas une spécification de production approuvée. Le prototype DKG/OPAQUE doit démontrer une génération des parts côté serveurs sans tiers de confiance client, puis l'enveloppe locale de clé de contenu et la remise sécurisée doivent être spécifiées et revues avant implémentation dans l'application. Aucune route API métier ne doit être activée avant la révision coordonnée des DTO/contrats contenant encore le champ historique `accessCode`.

**Garde-fous :** ne pas envoyer photo, message en clair ou code d'accès en clair au serveur ; ne pas présenter les bancs DKG/TOPRF/OPAQUE comme une sécurité de production ; ne pas prétendre que la stéganographie ou la suppression du cache garantit à elle seule confidentialité ou destruction.

## 9. Journal de suivi récent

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
| 2026-12-06 | Harnais STP-DKG 5/2 fiabilisé : exécution sous `ulimit -s 1966000`, marqueur de succès et aucun cheater détecté ; correction CI fusionnée. Le test reste une simulation mono-processus, pas un déploiement multi-serveurs. | PR [#2](https://github.com/Joe-dev93/kachima-app/pull/2), CI PR `47628629695`, CI post-fusion `47629016994`, commit `fa778170` |
| 2026-12-06 | PR #6 fusionnée à 11:23 UTC : synchronisation documentaire du statut projet, sans modification du code applicatif. | [PR #6](https://github.com/Joe-dev93/kachima-app/pull/6), commit squash `bccfef23d8b152826d27a9ce4e655caf7587d0a2` |
| 2026-12-06 | PR #7 fusionnée à 13:06:58 UTC : synchronisation du suivi mobile dans le document central ; fusion squash. | [PR #7](https://github.com/Joe-dev93/kachima-app/pull/7), commit `55d05322527717a8071e8b05330481b639b90aa1` |
| 2026-12-06 | PR #4 fusionnée à 12:01 UTC : premier écran mobile « Message secret prêt », sans pipeline image ni partage natif effectif. | [PR #4](https://github.com/Joe-dev93/kachima-app/pull/4), commit squash `915c562066e1ab345c23e7667f1003b34cfceadb` |
| 2026-12-06 | PR #5 ouverte, non draft, ciblant `main` : service de partage natif, plugin Expo, conteneur raccordé à `App.tsx`, contrôles URI locale/MIME/HTTPS et gestion d'erreurs. Branche historique désormais divergente (23 commits en avance, 13 en retard lors du dernier audit) ; ne pas fusionner en bloc. | [PR #5](https://github.com/Joe-dev93/kachima-app/pull/5), HEAD historique `2f49907`, CI verte `47640365184` |
| 2026-12-06 | Tests mobiles exécutés localement après synchronisation de la branche PR #5 : 5/5 réussis ; typecheck TypeScript réussi. Le partage réel sur appareil n'est pas encore vérifié. La CI GitHub du HEAD `2f49907` est réussie (run `47640365184`, quatre jobs réussis). | `npm run test --workspace=@kachima/mobile`, `npm run typecheck --workspace=@kachima/mobile` |
| 2026-12-06 | Décision dépendances mobile : conserver Expo 58.1.1, Fingerprint 0.22.0 et minimatch 10.2.6 ; aucun override forcé vers minimatch 11 et aucun `npm audit fix --force`. | Vérification locale `npm ls minimatch @expo/fingerprint expo --all` |
| 2026-12-07 | PR #9 fusionnée : sélection photo, copie cache locale et brouillon de message en mémoire. | PR [#9](https://github.com/Joe-dev93/kachima-app/pull/9), commit `68d4aced2f2283143bb879c837c236ea37d9b13d` |
| 2026-12-08 | PR #10 fusionnée : mise à jour des actions GitHub. | PR [#10](https://github.com/Joe-dev93/kachima-app/pull/10), commit `88cde0a4bd89ca6a9ea35ab93523b28d3b20ebac` |
| 2026-12-08 | PR #11 fusionnée : déclenchement du build Android sur push vers `main`. | PR [#11](https://github.com/Joe-dev93/kachima-app/pull/11), commit `92faaa86080e36314ebaffa253f2380c131f8bf0` |
| 2026-12-08 | PR #12 fusionnée : APK debug autonome avec bundle JavaScript inclus ; APK publié et ouverture confirmée sur le téléphone Android de l'utilisateur. | PR [#12](https://github.com/Joe-dev93/kachima-app/pull/12), commit `5d6d640abe3b1fe8da902b80e131415967e01ade`, build Android `48033893555` |
| 2026-12-08 | PR #13 fusionnée : fondation du lecteur Web ; tests, build du lecteur et CI complète sur `main` réussis. | PR [#13](https://github.com/Joe-dev93/kachima-app/pull/13), commit `68169465ce09514330a6471d75829cbc5a7feb7b`, CI `48057957198` |


| 2026-12-08 | PR #14 fusionnée : synchronisation documentaire de l'état du projet. | [PR #14](https://github.com/Joe-dev93/kachima-app/pull/14) |
| 2026-12-08 | PR #15 fusionnée : le lecteur bloque la sélection de photo lorsque la référence de message est invalide. | [PR #15](https://github.com/Joe-dev93/kachima-app/pull/15) |
| 2026-12-08 | PR #17 fusionnée : limite de texte partagée à 500 points de code Unicode et tests emoji. | [PR #17](https://github.com/Joe-dev93/kachima-app/pull/17), commit `3c93a7fd30b1cbd89df1933441036a3c0aab2495`, CI `48064735362` |
| 2026-12-09 | PR #18 fusionnée : suppression best-effort des copies photo partielles en cache ; CI post-fusion verte et APK Android publié. | [PR #18](https://github.com/Joe-dev93/kachima-app/pull/18), commit `79184798f09e128b206ba91edebe53d19940222a`, CI `48255998483`, Android `48255998492` |
| 2026-12-09 | PR #19 fusionnée : contrôle de signature JPEG/PNG/WebP du fichier sélectionné avant aperçu, tests MIME falsifiés et validations asynchrones. CI complète 4/4 verte. | [PR #19](https://github.com/Joe-dev93/kachima-app/pull/19), commit `f31fbbe962a7aa6be37ace1dd0dcde49a73b96f5`, CI `48258228392` |

| 2026-12-09 | PR #21 fusionnée : annulation des sélections photo obsolètes et correction du faux positif du scanner de journaux PIN. CI complète 4/4 verte ; build Android sur `main` en cours. | [PR #21](https://github.com/Joe-dev93/kachima-app/pull/21), commit `1266bf55020d497559ce62c29518e9b93f3bdc8a`, CI `48260041597`, CI main `48261065386`, Android `48261065509` |

| 2026-12-09 | PR #22 fusionnée : synchronisation du document central après PR #21. Le build Android du commit #21 a réussi et publié `kachima-android-debug` (~49,9 Mo). | [PR #22](https://github.com/Joe-dev93/kachima-app/pull/22), commit `903432978617cf216127dfe028e664c25377f942`, Android `48261065509` |

| 2026-12-09 | PR #24 fusionnée : mise à jour du document central pour enregistrer le build Android réussi sur `main` (run 48261065509). | [PR #24](https://github.com/Joe-dev93/kachima-app/pull/24), commit `8aa5da3367b6a883bf494c585989cde74bece19d` |
| 2026-12-09 | PR #25 fusionnée : simulation d'aperçu local de 15 secondes, compte à rebours accessible, retrait à l'expiration et tests associés. CI PR 4/4 verte ; CI post-fusion main en cours. | [PR #25](https://github.com/Joe-dev93/kachima-app/pull/25), commit `5df99fc3b9a8e21b347ad003757f35c4eeca9b62`, CI `48262846689`, CI main `48263433220` |

| 2026-12-09 | PR #26 fusionnée : synchronisation documentaire du statut après PR #25. | [PR #26](https://github.com/Joe-dev93/kachima-app/pull/26), commit `3442697e0641400a6ce0eb4821a399114d47232a`, CI `48263539740` |
| 2026-12-09 | PR #27 fusionnée : accessibilité du compteur de message, annonce de la limite Unicode et états accessibles des boutons. CI PR 4/4 verte ; build Android PR et CI main en cours. | [PR #27](https://github.com/Joe-dev93/kachima-app/pull/27), commit `bf8c51c7f5fc95892c26dbcfa1f81065cbc4990c`, CI `48263669618`, Android PR `48263669647`, CI main `48264478205`, Android main `48264478305` |

À chaque étape, compléter ce journal avec le commit et le résultat CI exact.

| 2026-12-09 | PR #29 fusionnée : le brouillon texte est présenté explicitement comme local et non chiffré ; le partage reste bloqué sans URL réelle. | [PR #29](https://github.com/Joe-dev93/kachima-app/pull/29), commit `b5fd3e928ca51df2c5148a264abc5af4b414afdf`, CI `48265538352` |
| 2026-12-09 | PR #30 fusionnée : annulation des validations d'image obsolètes dans le lecteur Web ; trois tests dédiés. CI PR `48265800175` réussie ; CI post-fusion `main` `48272654335` en cours. | [PR #30](https://github.com/Joe-dev93/kachima-app/pull/30), commit `0d7304984bcab2dffe915fd8deec813d960b65b0` |

| 2026-12-09 | PR #31 fusionnée : synchronisation du document central après les PR #29 et #30. CI de la PR #31 réussie sur les quatre jobs. | [PR #31](https://github.com/Joe-dev93/kachima-app/pull/31), commit `acd360d61b1b1b03180142e1f6710f6094a0a8ca`, CI `48272891339` |
| 2026-12-09 | PR #32 fusionnée : contrôle de signature JPEG/PNG/WebP côté mobile avant copie en cache ; tests unitaires dédiés. CI PR 4/4 verte ; build APK PR en cours. | [PR #32](https://github.com/Joe-dev93/kachima-app/pull/32), commit `12350ee7c7587b3b86c8f882bfbf37a750d3769d`, CI `48273494551`, Android `48273494526` |
| 2026-12-12 | Première APK Release signée produite et vérifiée localement (`apksigner verify` : v2 valide). Correction du workflow Release : `testDebugUnitTest` à la place de `testReleaseUnitTest`. Les jobs GitHub Actions de la PR ne démarrent pas : paiements du compte échoués ou plafond de dépenses atteint. | PR #59 |
| 2026-12-13 | Workflow GitHub Release validé de bout en bout : APK signée produite et vérifiée par `apksigner` (empreinte identique au build local) ; correctifs PR #59 (`testDebugUnitTest`) et PR #60 (chemin d'`apksigner`). Facturation Actions rétablie. | PR #59, PR #60, run `49090098799` |
| 2026-12-14 | Photo : deux défauts d'`inJustDecodeBounds` corrigés (validation, PR #62 ; aperçu, PR #63). Décision de périmètre : expéditeur Android seul, destinataire via le lecteur Web (ADR-004) ; pas de portage Windows/macOS pour l'instant. | PR #62, PR #63, ADR-004 |
| 2026-12-14 | APK 0.1.1 installée et testée sur téléphone Android : parcours photo, aperçu, brouillon et effacement conformes. Ordre des étapes imposé (photo puis message). Reste hors périmètre : chiffrement, dissimulation, lecteur Web fonctionnel, test de bout en bout (protocole d'accès non approuvé). | PR #65, build `e0fda85` |
| 2026-12-14 | PR #41 (spécification de liaison photo / paquet / référence Reader, proposition non validée), PR #57 (test C de l'adaptateur local part DKG → callback OPAQUE) et PR #40 (audit source des interfaces DKG/OPAQUE, section 13 du protocole d'accès) intégrées. Documents et banc de laboratoire uniquement : aucun protocole, aucune route API ni persistance de données de déverrouillage n'est approuvé. | PR #40, PR #41, PR #57 |
| 2026-12-15 | Stéganographie : prototype jetable (hors dépôt) et simulation de recompression (JPEG, redimensionnement) ; DCT-QIM survit à la recompression simulée avec environ 256 à 512 octets robustes à 1024 px, LSB détruit, recadrage non géré. Écart de capacité avec la limite de 500 caractères. Revue de projets publics (Phasm, GPL-3.0 ; opaque-ke, MIT/Apache-2.0) : aucune intégration décidée. Test sur messageries réelles (Telegram, WhatsApp) **reporté à la prochaine APK** par le propriétaire du dépôt. | décision du propriétaire |
| 2026-12-15 | Décisions du propriétaire consignées (ADR-005) : stéganographie conservée, lecture en ligne, 3 essais par message, trois domaines d'exploitation indépendants, libopaque/liboprf en piste de laboratoire sans adoption. Limite du brouillon Android réduite à 140 octets UTF-8 (PR #68, valeur provisoire) ; `@kachima/core`, OpenAPI et lecteur à aligner après validation du protocole. Version 0.1.2 (`versionCode` 3). | PR #67, #68 |
| 2026-12-16 | Cahier des charges du module de dissimulation (interface, critères d'acceptation, candidats) ; aucune méthode choisie, Phasm non compilé. | `docs/specification-module-dissimulation-v1.md` |
| 2026-12-16 | Banc d'essai de dissimulation `security-lab/stego-bench` (sept critères du cahier des charges, adaptateurs interchangeables, test CI). Validation de l'outil sur photos synthétiques : témoin LSB échoue toute recompression, prototype DCT jetable satisfait les critères de robustesse mais pas la qualité visuelle (PSNR 33,3 dB pour 38 dB minimum). Aucune méthode choisie ; à refaire sur photos réelles. | `security-lab/stego-bench/` |
| 2026-12-16 | Dossier de revue cryptographique indépendante (périmètre, hypothèses, état des preuves de laboratoire, douze questions au relecteur, pièces à fournir) ; brouillon à valider avant envoi, aucun relecteur choisi. | `docs/dossier-revue-cryptographique-v1.md` |
| 2026-12-16 | Lot « sans sécurité » (verrou ADR-003 maintenu) : Android — aide pas à pas, messages de refus de photo explicites, tests automatiques du parcours sur la JVM (Robolectric + Compose, sans émulateur ni vrai sélecteur Android) ; lecteur web — messages d'erreur explicites (dont l'avertissement contre les captures d'écran), étapes de lecture annoncées comme non actives, tests des messages. Aucun chiffrement, code PIN, partage ni route sensible. Dissimulation : aucune méthode pour la version privée, message à transporter autrement, à ajouter plus tard. | PR #73 et PR du lecteur |


## 10. Mise à jour vérifiée — 10 décembre 2026 (PR #39 à #55)

**HEAD de référence :** `2838c884d82d324b401cad1b12bfa02e30ed8fe1` sur `main`.

- **PR #39** : tests des limites de dimensions décodées du lecteur fusionnés ; CI post-fusion #313 (run `48500491264`) réussie.
- **PR #43** : fondation Android native Kotlin + Jetpack Compose fusionnée (merge commit `10c378aa39ff2295b93896b715b241c795b9ffc0`). Elle ne constitue pas le parcours complet.
- **PR #49 à #52** : tests de distribution de partage zéro et d'équivalence 3hashTDH/OPRF pour les trois paires 2-sur-3 ; preuves de laboratoire uniquement, pas de transport pair-à-pair réseau ni de DKG de production.
- **PR #53** : audit du callback OPAQUE keygen et du chemin d'authentification fusionné ; audit documentaire uniquement.
- **PR #54** : écran expéditeur Compose, sélection et validation d'image, aperçu borné en mémoire, brouillon local Unicode et `FLAG_SECURE`. Tests Kotlin et compilation APK debug réussis. Le partage reste désactivé ; aucun message sécurisé réel n'est créé.
- **PR #55** : pipeline protégé préparant la signature Release, `assembleRelease` et `apksigner verify`, fusionné sur le commit courant. Le job est volontairement conditionné à la variable GitHub `KACHIMA_RELEASE_ENABLED=true` et aux secrets du keystore. Aucun APK Release signée n'a encore été produite ni vérifiée.
- La CI de PR #55 a réussi : Android native run `48567708044` et CI KACHIMA run `48567707879`, tous les jobs terminés avec succès.

### État Android natif après PR #54/#55

Le module `apps/android-native` contient maintenant la fondation Kotlin/Compose, `FLAG_SECURE`, validation JPEG/PNG/WebP avec limites 12 000 px / 24 MP, aperçu mémoire sous-échantillonné, brouillon local limité à 500 points de code Unicode, et configuration `API_BASE_URL` / `READER_BASE_URL`. La pipeline Release est préparée mais reste inactive sans secrets et variable de dépôt. Le partage `Intent.ACTION_SEND` n'est pas activé car aucune référence de message sécurisée réelle n'est disponible.

### Prochaine tâche sécurité

Poursuivre le banc d'intégration isolé DKG/OPAQUE décrit en section 12.6 et dans `docs/audit-integration-opaque-keygen-v1.md` : raccorder dans un test C les parts TP-DKG locales au callback d'inscription et au record serveur d'authentification, en maintenant la séparation stricte entre scalaire TOPRF et part zéro 3hashTDH. Le coordinateur ne doit recevoir aucune part scalaire privée. Conserver les tests hors des routes API et des données utilisateur. Ne pas modifier les DTO, OpenAPI, schémas SQL ou activer les routes métier tant que ce banc et le protocole de remise du secret ne sont pas validés.

### Critères finaux de livraison

1. PR #39 et CI : validés.
2. Routes API sensibles, idempotence, anti-brute-force, révocation et zéro donnée sensible en clair dans PostgreSQL : non réalisés / bloqués par validation du protocole.
3. Application Kotlin/Compose, `FLAG_SECURE` et validation d'image : fondation réalisée ; partage natif réel encore à raccorder.
4. Parcours bout-en-bout expéditeur → lecteur → PIN → déchiffrement → 15 secondes → révocation : non réalisé.
5. `./gradlew assembleRelease` et `apksigner verify` sur l'APK finale signée : **réalisés localement le 12 décembre 2026** par le propriétaire du dépôt (Windows, JDK 17, Gradle 9.6.0, keystore PKCS12 RSA 3072 hors dépôt). `./gradlew testDebugUnitTest assembleRelease` : `BUILD SUCCESSFUL` ; `apksigner verify` : `Verifies`, schéma v2 valide, un signataire, empreinte SHA-256 du certificat `19b67c926c6ba34ea5c9bf3b9d12743e23e7e50d9fb81cb2941f4980cd0f5798`. Le workflow GitHub « Build Final Signed Release APK » a ensuite été exécuté avec succès le 13 décembre 2026 (run `49090098799`, déclenchement manuel sur `main`, commit `0f61ee8`) : tests, build signé, `apksigner verify` (v2 valide, un signataire, RSA 3072, même empreinte SHA-256 de certificat que le build local) et upload de l'artefact `kachima-android-release-final` (environ 1,1 Mo). Un premier run avait échoué à la vérification (`apksigner` absent du PATH du runner), corrigé par la PR #60. Installation et lancement validés sur un téléphone Android par le propriétaire du dépôt le 14 décembre 2026 (build 0.1.1, commit `e0fda85`) : sélection de la photo, aperçu, saisie du brouillon, changement de photo, retrait de la photo et effacement du brouillon fonctionnent ; le champ de texte reste désactivé tant qu'aucune photo n'est acceptée. Des tests précédents (builds 0.1.0 et correctif PR #62) avaient révélé deux défauts de lecture d'image (`inJustDecodeBounds` renvoie `null` par conception), corrigés par les PR #62 et #63, puis un aperçu instable lié au recyclage manuel du bitmap, supprimé par la PR #65. Cause du dernier point non démontrée, le test final étant concluant. Cette APK ne contient que la préparation côté expéditeur ; le partage reste désactivé. Les tâches `testReleaseUnitTest` n'existent pas avec AGP 9 : seule `testDebugUnitTest` est disponible.

Ne pas recommencer les contrôles déjà verts sans changement de code ou défaut reproduit. Mettre à jour cette section après chaque lot effectivement fusionné.

# État de référence du projet KACHIMA

**Dernière vérification :** 8 décembre 2026 après fusion des PR #14 et #15 ; HEAD `8b752a2fabd481cb8cf41134ace1784c750c4a66`  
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

## 7. Sécurité et protocole — prochaine action du chantier

**Lots terminés :** audit des ports applicatifs ; tests isolés TOPRF et DKG ; compilation et tests standards libopaque/liboprf ; vecteur réel 1 RFC 9807 ; test d'intégration OPAQUE à seuil 2-sur-3 avec PIN de quatre chiffres. Ces tests sont acquis et ne sont pas à refaire.

**CI complète de référence :** [run post-fusion 47629016994](https://github.com/Joe-dev93/kachima-app/actions/runs/47629016994) — réussite complète après fusion de la correction du harnais STP-DKG ; TypeScript, TOPRF, DKG, liboprf/libopaque, OPAQUE-Store et test KACHIMA sont verts. La CI de validation de la PR est également verte : [run 47628629695](https://github.com/Joe-dev93/kachima-app/actions/runs/47628629695).

**Résultat OPAQUE de référence :** deux serveurs sur trois suffisent à récupérer la donnée protégée ; un seul ne suffit pas ; un mauvais code est refusé ; une tentative erronée n'empêche pas une lecture correcte ultérieure ; le PIN de test n'apparaît pas dans les journaux. Ce test conserve toutefois le TP-DKG piloté par le client et ne valide pas le modèle de génération des parts de production. Le blob utilisé est un artefact de test stocké par OPAQUE-Store ; KACHIMA doit placer localement l'enveloppe de la clé de contenu dans la photo.

**Lot terminé — fiabilisation du harnais STP-DKG 5/2 :** le premier lancement 5/2 avec la limite de pile par défaut de la CI se terminait par un segfault (code 139), même après l'initialisation des états du harnais. Le test a ensuite été relancé avec `ulimit -s 1966000`, la même limite que celle utilisée par le test amont 9/4. Il a atteint le marqueur de succès du harnais (`ewige blumenkraft!!5!`) sans cheater détecté. La correction est intégrée dans `.github/workflows/ci.yml` par la PR [#2](https://github.com/Joe-dev93/kachima-app/pull/2). Cela confirme le problème de limite de pile du banc d'essai dans le runner CI ; ce n'est pas une validation de sécurité ou de déploiement du protocole en production.

**Limite de portée :** le programme amont STP-DKG testé simule le coordonnateur STP et les cinq pairs dans un seul processus, avec un transport réseau en mémoire. Le succès 5/2 valide ce scénario de laboratoire et ce paramétrage d'exécution uniquement. Il ne prouve pas encore le fonctionnement entre cinq serveurs indépendants, les hypothèses de confiance envers le STP, ni la résistance aux pannes et aux collusions. Le STP-DKG épinglé refuse toujours 2-sur-3 (`t >= 2` et `n >= 2*t+1`).

**Prochaine tâche concrète :** construire un banc d'intégration isolé dans lequel les parts DKG sont détenues séparément par les serveurs et où aucun client ne joue le rôle de tiers de confiance pour générer la clé OPRF. Étudier d'abord le rôle de coordination et les hypothèses de confiance du STP ; puis connecter le scalaire de `share[0]` au callback `keygen` de `opaque_CreateRegistrationResponse_core`. La part auxiliaire `zero` de 3hashTDH doit être générée séparément, avec un index correspondant à celui de la part DKG ; elle ne doit pas être confondue avec `share[1]`, qui sert au contrôle VSS. Le même seuil devra être testé à l'inscription et à l'authentification, avec refus sous le seuil et sans reconstruction de la clé complète côté client. Le partage de zéro, le transport des messages et la génération/rotation des parts restent à spécifier et à auditer. Si trois nœuds avec seuil 2-sur-3 sont une exigence produit, il faudra retenir un DKG compatible plutôt que contourner la contrainte de cette bibliothèque. Aucun raccordement à l'API tant que ce banc, l'enveloppe locale et la persistance protégée ne sont pas validés.

**Risque résiduel à traiter :** un PIN de quatre chiffres n'offre que 10 000 possibilités. La compromission d'un nombre suffisant de parts serveur et des enregistrements associés peut permettre une recherche hors ligne. Cette limite doit être explicitement intégrée au modèle de menace ; aucun secret utilisateur supplémentaire n'est ajouté au parcours.
## 8. Applications mobiles et lecteur Web — état vérifié au 8 décembre 2026

### PR et commits fusionnés sur `main`

Les lots ci-dessous sont réalisés. Ils ne doivent pas être recommencés sans défaut concret reproduit.

- **PR #9** — sélection de photo et brouillon local : fusionnée le 7 décembre, squash `68d4aced2f2283143bb879c837c236ea37d9b13d`.
- **PR #10** — mise à jour des actions GitHub vers les versions récentes : fusionnée le 8 décembre, squash `88cde0a4bd89ca6a9ea35ab93523b28d3b20ebac`.
- **PR #11** — ajout de `main` au déclencheur push du build Android : fusionnée le 8 décembre, squash `92faaa86080e36314ebaffa253f2380c131f8bf0`.
- **PR #12** — inclusion du bundle JavaScript dans l'APK debug autonome et correction des imports Metro de `@kachima/core` : fusionnée le 8 décembre, squash `5d6d640abe3b1fe8da902b80e131415967e01ade`.
- **PR #13** — fondation du lecteur Web destinataire : fusionnée le 8 décembre, squash `68169465ce09514330a6471d75829cbc5a7feb7b`.
- **PR #14** — synchronisation de l'état de référence du projet après les lots mobiles et lecteur : fusionnée le 8 décembre, squash `ceae99346b0a95a9df289229365c9395740c346d`.
- **PR #15** — blocage de la sélection photo lorsque le lien lecteur ne contient pas une référence KACHIMA valide : fusionnée le 8 décembre, squash `8b752a2fabd481cb8cf41134ace1784c750c4a66`.

Le HEAD actuel de `main` est `8b752a2fabd481cb8cf41134ace1784c750c4a66`. La CI de la PR #14, run [48060298690](https://github.com/Joe-dev93/kachima-app/actions/runs/48060298690), a réussi pour les quatre jobs. La CI de la PR #15, run [48062194367](https://github.com/Joe-dev93/kachima-app/actions/runs/48062194367), a également réussi pour les quatre jobs (TOPRF, DKG, OPAQUE et TypeScript/tests/build du lecteur).

### Application Android expéditeur — réalisé

Le code présent dans `apps/mobile` comprend :

- sélection d'une photo depuis la photothèque ;
- validation JPEG, PNG ou WebP, avec une limite de 15 Mo ;
- copie locale dans le cache privé de l'application et aperçu ;
- remplacement et retrait de la photo, avec tentative de nettoyage du cache ;
- brouillon de texte conservé en mémoire, limité à 500 points de code Unicode ;
- service de partage natif et conteneur de l'écran « Message secret prêt ».

Le parcours de sélection et le brouillon local sont donc déjà raccordés à `App.tsx`. La photo et le texte de ce parcours ne sont pas envoyés à l'API.

**Limite fonctionnelle restante :** le partage natif attend une véritable URL HTTPS du lecteur. Aucune URL de message réel n'est encore produite ; le bouton de partage ne constitue donc pas encore un parcours expéditeur-destinataire opérationnel. Le message n'est pas encore chiffré ni embarqué dans l'image. Le nettoyage du cache ne garantit pas un effacement physique sécurisé.

### Lecteur Web destinataire — fondation réalisée

Le workspace `apps/reader` contient maintenant :

- une application React + TypeScript compilée avec Vite ;
- la route `/read/:messageReference` et la validation de forme de la référence ;
- la sélection locale et l'aperçu d'une image JPEG, PNG ou WebP de 15 Mo maximum ;
- la révocation de l'URL locale d'aperçu et la remise à zéro du champ fichier après retrait.

Les tests du lecteur et sa compilation de production sont intégrés à la CI. Cette fondation ne constitue **pas encore** un lecteur de message fonctionnel : elle ne vérifie aucun code, ne demande aucune autorisation API, ne transporte ni n'extrait de paquet chiffré, ne déchiffre aucun contenu et n'affiche aucun message secret pendant 15 secondes. La photo choisie reste locale au navigateur à cette étape.

### APK Android et vérification sur téléphone

Le workflow Android est configuré pour se déclencher sur les pushes vers `main` lorsque les chemins mobile/core concernés changent. Les PR #14 et #15 ne modifient pas ces chemins : elles n'ont donc pas produit de nouvel APK. Le dernier build Android vérifié reste le run [48033893555](https://github.com/Joe-dev93/kachima-app/actions/runs/48033893555), sur le commit `5d6d640` (PR #12), avec succès et publication de l'artefact `kachima-android-debug`. L'utilisateur a installé cet APK sur son téléphone Android et a confirmé que l'application s'ouvrait correctement.

Les PR #13 et #15 concernent le lecteur Web ; elles n'ont pas déclenché de nouveau build Android. L'APK de référence reste donc celui construit sur `5d6d640` ; il ne faut pas le présenter comme un nouvel APK contenant les changements du lecteur Web.

### PR #5 — branche historique à ne pas fusionner en bloc

La PR [#5](https://github.com/Joe-dev93/kachima-app/pull/5) est toujours ouverte. La comparaison actuelle avec `main` indique une branche divergente : 23 commits en avance et 9 en retard. Son ancien descriptif ne reflète plus l'état actuel du dépôt. Certains fichiers de sa différence historique ont depuis été remplacés ou enrichis par les PR ultérieures (#9 à #13).

Ne pas fusionner cette branche en bloc et ne pas recommencer son travail. Avant toute action sur la PR #5, comparer uniquement ses changements encore uniques à `main`, fichier par fichier, puis décider de son traitement. Aucun rebase, force-push ou merge automatique n'est autorisé par ce suivi.

### Prochain travail réel — sans refaire les fondations

Les tâches suivantes sont **non réalisées** et ne doivent commencer qu'après vérification des contrats et des décisions de sécurité existantes :

1. Auditer les changements encore uniques de la PR #5 par rapport à `main`, sans reprendre ses anciens fichiers obsolètes.
2. Finaliser et valider le protocole de préparation du paquet secret côté client et le mécanisme de remise du secret au destinataire. Le document `docs/protocole-acces-deverrouillage-v1.md` reste une proposition de travail, pas une spécification de production approuvée.
3. Seulement après validation du protocole, implémenter et tester l'intégration entre préparation locale de l'expéditeur, transport des seules métadonnées autorisées et lecture/déchiffrement côté navigateur.
4. Relier ensuite l'URL réelle du lecteur au partage natif, vérifier le partage sur téléphone, puis produire un nouvel APK autonome et vérifier son artefact GitHub.

### Journal complémentaire — PR #14 et #15

- PR #14 fusionnée en squash : `ceae99346b0a95a9df289229365c9395740c346d`.
- PR #15 fusionnée en squash : `8b752a2fabd481cb8cf41134ace1784c750c4a66`.
- Vérification GitHub après fusion : `main` pointe sur `8b752a2fabd481cb8cf41134ace1784c750c4a66`.
- La PR #15 a passé les quatre contrôles CI. Elle protège le lecteur contre les liens sans référence valide, sans ajouter d'authentification ni de déchiffrement.
- Prochaine priorité produit : avancer sur la préparation locale du message et l'intégration lecteur/expéditeur uniquement après validation des spécifications de sécurité ; aucun faux lien HTTPS ou partage simulé ne doit être ajouté pour activer artificiellement le bouton de partage.

**Garde-fous :** ne pas envoyer photo, message en clair ou code d'accès en clair au serveur ; ne pas activer les routes API métier avant la révision coordonnée des DTO/contrats qui contiennent encore le champ historique `accessCode` ; ne pas présenter les bancs DKG/TOPRF/OPAQUE comme une sécurité de production ; ne pas prétendre que la stéganographie ou la suppression du cache garantit à elle seule confidentialité ou destruction.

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
| 2026-12-06 | PR #5 ouverte, non draft, ciblant `main` : service de partage natif, plugin Expo, conteneur raccordé à `App.tsx`, contrôles URI locale/MIME/HTTPS et gestion d'erreurs. Après fusion de la PR #7, branche divergente de `main` (23 commits en avance, 3 en retard) ; GitHub indique `mergeable: false`. | [PR #5](https://github.com/Joe-dev93/kachima-app/pull/5), HEAD `2f49907`, CI verte `47640365184` |
| 2026-12-06 | Tests mobiles exécutés localement après synchronisation de la branche PR #5 : 5/5 réussis ; typecheck TypeScript réussi. Le partage réel sur appareil n'est pas encore vérifié. La CI GitHub du HEAD `2f49907` est réussie (run `47640365184`, quatre jobs réussis). | `npm run test --workspace=@kachima/mobile`, `npm run typecheck --workspace=@kachima/mobile` |
| 2026-12-06 | Décision dépendances mobile : conserver Expo 58.1.1, Fingerprint 0.22.0 et minimatch 10.2.6 ; aucun override forcé vers minimatch 11 et aucun `npm audit fix --force`. | Vérification locale `npm ls minimatch @expo/fingerprint expo --all` |
| 2026-12-07 | PR #9 fusionnée : sélection photo, copie cache locale et brouillon de message en mémoire. | PR [#9](https://github.com/Joe-dev93/kachima-app/pull/9), commit `68d4aced2f2283143bb879c837c236ea37d9b13d` |
| 2026-12-08 | PR #10 fusionnée : mise à jour des actions GitHub. | PR [#10](https://github.com/Joe-dev93/kachima-app/pull/10), commit `88cde0a4bd89ca6a9ea35ab93523b28d3b20ebac` |
| 2026-12-08 | PR #11 fusionnée : déclenchement du build Android sur push vers `main`. | PR [#11](https://github.com/Joe-dev93/kachima-app/pull/11), commit `92faaa86080e36314ebaffa253f2380c131f8bf0` |
| 2026-12-08 | PR #12 fusionnée : APK debug autonome avec bundle JavaScript inclus ; APK publié et ouverture confirmée sur le téléphone Android de l'utilisateur. | PR [#12](https://github.com/Joe-dev93/kachima-app/pull/12), commit `5d6d640abe3b1fe8da902b80e131415967e01ade`, build Android `48033893555` |
| 2026-12-08 | PR #13 fusionnée : fondation du lecteur Web ; tests, build du lecteur et CI complète sur `main` réussis. | PR [#13](https://github.com/Joe-dev93/kachima-app/pull/13), commit `68169465ce09514330a6471d75829cbc5a7feb7b`, CI `48057957198` |


À chaque étape, compléter ce journal avec le commit et le résultat CI exact.

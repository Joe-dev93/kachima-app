# Dossier de revue cryptographique indépendante — KACHIMA

Statut : brouillon du 16 décembre 2026, à valider par le propriétaire du dépôt avant envoi à un relecteur. Il ne valide aucune conception : il rassemble ce qu'un relecteur doit lire, ce qui a été testé, ce qui ne l'a pas été et les questions précises auxquelles il doit répondre. Les décisions du propriétaire sont dans `docs/decisions/ADR-005-decisions-protocole-acces.md`.

## 1. Objet de la revue

Obtenir un avis indépendant sur le protocole d'accès de KACHIMA avant d'autoriser tout code de sécurité (verrou ADR-003) : un message court est chiffré sur l'appareil de l'expéditeur, caché dans une photo, puis lu par un destinataire qui saisit un code de **quatre chiffres** reçu séparément, sans compte ni installation.

Résultat attendu du relecteur : un rapport écrit indiquant, pour chaque question du §6, une conclusion (satisfaisant, satisfaisant sous conditions, non satisfaisant) avec justification, et la liste des conditions à remplir avant mise en production.

## 2. Périmètre

**Dans le périmètre :** la séquence d'enregistrement et de lecture (`docs/protocole-acces-deverrouillage-v1.md`, sections 5 à 7), la composition OPAQUE avec OPRF à seuil 2-sur-3, la gestion de la clé d'exportation et de la clé de contenu, le modèle de menace, la limitation des tentatives, la révocation et l'expiration, les bancs d'essai du laboratoire.

**Hors périmètre :** la méthode de dissimulation dans la photo (spécifiée à part dans `docs/specification-module-dissimulation-v1.md`) ; l'interface utilisateur ; la sécurité de l'hébergement ; le code de l'application, de l'API et du lecteur (volontairement non écrit pour la partie sécurité).

## 3. Le système en résumé

- Secret court : code uniforme de 4 chiffres (10 000 valeurs, environ 13,3 bits), communiqué par l'expéditeur au destinataire par une messagerie existante **avant** la photo.
- Création : le code sert de mot de passe OPAQUE (RFC 9807), lié à une référence de message. L'expéditeur obtient une `export_key` inconnue du serveur, dérive une clé d'enveloppe, enveloppe une clé de contenu aléatoire et chiffre le message avec un AEAD standard. La photo porte le texte chiffré et la clé de contenu enveloppée ; le serveur ne reçoit ni photo, ni contenu, ni code, ni clé.
- Lecture : le lecteur web rejoue OPAQUE avec la référence et le code saisi, récupère la même `export_key`, ouvre l'enveloppe et déchiffre dans le navigateur ; affichage de 15 secondes.
- Secret OPRF réparti sur **trois serveurs, seuil 2-sur-3**, dans trois domaines d'exploitation indépendants (décision 4 de l'ADR-005), pour qu'un serveur compromis ne permette pas la recherche exhaustive hors ligne.
- Tentatives : 3 par message (décision 3), lecture exigeant une connexion (décision 2).
- Message : 140 octets UTF-8 au plus (dissimulation limitée en capacité).

## 4. Hypothèses de confiance et risques acceptés

- Le propriétaire accepte le risque résiduel d'une compromission d'au moins deux serveurs sur trois : une recherche hors ligne sur les 10 000 codes devient alors possible (décision 1).
- Une personne qui possède la photo **et** le code peut lire le message ; la révocation ne couvre pas une copie déjà affichée ou capturée.
- L'affichage de 15 secondes n'empêche ni la capture d'écran ni la copie.
- Le propriétaire administre l'ensemble du service : son compte administrateur est un point de défaillance résiduel.

## 5. État des preuves (laboratoire uniquement)

| Élément | Ce qui est testé | Ce qui ne l'est pas |
|---|---|---|
| `security-lab/toprf` (Go) | combinaisons 2-sur-3, refus d'une seule part ; distribution par un dealer de test | pas de DKG, pas d'indépendance des participants |
| `security-lab/dkg` (Go) | cérémonie DKG 2-sur-3 | pas de lien avec le TOPRF (versions de bibliothèque incompatibles) |
| `security-lab/libopaque` (C) | OPAQUE-Store avec trois serveurs : trois paires 2-sur-3 acceptées, un seul serveur refusé, PIN erroné refusé, absence du PIN dans les journaux ; TP-DKG 3/2 amont ; adaptateur de la part locale vers le callback `keygen` ; vecteur réel 1 de la RFC 9807 | quatre processus sur le même hôte ; coordinateur de test, pas de coordinateur KACHIMA ; parts zéro 3hashTDH créées de façon centralisée par le client de référence ; six vecteurs réels et trois vecteurs factices non tous exécutés |
| Application Android, lecteur web, API | fondations sans sécurité (sélection de photo, brouillon, état des messages) | aucun code PIN, chiffrement, grant ni route sensible |

Détail et références de CI : `docs/protocole-acces-deverrouillage-v1.md` sections 12 et 13, `docs/audit-integration-opaque-keygen-v1.md`, `docs/ETAT-PROJET-KACHIMA.md`.

## 6. Questions pour le relecteur

1. **Composition.** La composition OPAQUE (RFC 9807) avec OPRF à seuil 3hashTDH, parts issues d'un DKG, est-elle sûre ? Une preuve ou une analyse publiée la couvre-t-elle ? À défaut, quelle composition recommande-t-il pour un seuil 2-sur-3 ?
2. **Remplacement du TOPRF.** Le remplacement de l'évaluation OPRF mono-serveur dans `libopaque` par le chemin à seuil conserve-t-il les propriétés d'OPAQUE (résistance aux attaques hors ligne sans le seuil, secret de la clé d'exportation) ?
3. **DKG.** Le DKG 2-sur-3 (TP-DKG de `liboprf`, non robuste) est-il adapté ? Quel est le rôle de confiance exact du coordinateur, et que peut faire un coordinateur malveillant ? Quelle alternative si l'abandon d'un pair impose de recommencer ?
4. **Parts zéro.** Génération et distribution du partage de zéro 3hashTDH : le schéma décentralisé du laboratoire (PR #50) est-il correct ? Que doit garantir la liaison d'index avec la part DKG ?
5. **PIN à 4 chiffres.** Avec trois tentatives par message, la probabilité de réussite d'une attaque en ligne est d'environ 0,03 % par message (3 sur 10 000). Cette marge est-elle suffisante, y compris contre une attaque répartie sur de nombreux messages ? Comment éviter qu'un tiers qui connaît la référence verrouille le message d'un destinataire légitime en épuisant les tentatives ?
6. **Comptabilisation.** Comment compter les échanges abandonnés avant la confirmation finale, les demandes concurrentes et les rejeux sans créer un oracle ou un déni de service ?
7. **Enveloppe de la clé de contenu.** Dérivation de la clé d'enveloppe depuis `export_key` (KDF, contexte lié à la référence du message, versionnage), choix de l'AEAD, protection contre le remplacement de l'enveloppe ou du texte chiffré par un autre message de la même photo ou du même serveur.
8. **Clé de session.** La clé de session OPAQUE ne doit pas envelopper la clé de contenu (le serveur la connaît) : le protocole l'évite-t-il partout ?
9. **Révocation et expiration.** Limites et garanties réelles côté serveur, états après expiration pendant un échange en cours.
10. **Exploitation.** Isolation des parts OPRF (trois domaines indépendants), rotation, sauvegarde, journaux, effacement des buffers secrets ; critères minimaux pour considérer les trois domaines comme réellement indépendants.
11. **Bibliothèques et licences.** Maintenance de `libopaque` et `liboprf` (dernier commit repéré en juin 2025, licence LGPL-3.0 pour la bibliothèque C, GPL-3.0 annoncée pour le paquet npm), alternative `opaque-ke` (MIT ou Apache-2.0, audité en 2021 sur une ancienne version, sans seuil) : laquelle recommande-t-il, et quel audit de l'intégration est nécessaire ?
12. **Lecteur web.** Exécution de la bibliothèque dans le navigateur (WebAssembly compilé depuis la source C), absence de fuite du code ou de `export_key` (journaux, extensions, stockage), politique de sécurité du contenu.

## 7. Pièces à fournir au relecteur

- `docs/protocole-acces-deverrouillage-v1.md` (protocole, orientation, audits des sections 11 à 13).
- `docs/decisions/ADR-003-android-native-kotlin-compose.md`, `ADR-004-perimetre-plateformes.md`, `ADR-005-decisions-protocole-acces.md`.
- `docs/liaison-paquet-photo-reference-v1.md` (liaison photo, paquet et référence).
- `docs/audit-integration-opaque-keygen-v1.md`.
- `security-lab/` (toprf, dkg, libopaque) et les exécutions de CI citées.
- Le commit de `main` figé à la date d'envoi.

## 8. Modalités à fixer par le propriétaire

- Choix et contact du relecteur (cabinet ou expert indépendant en cryptographie appliquée ayant l'expérience d'OPAQUE ou des PAKE).
- Budget, délai et format du rapport ; accord de confidentialité si le dépôt est privé.
- Accès : le dépôt est privé ; un accès en lecture ou une archive du commit figé est nécessaire.
- Suite : un rapport « satisfaisant sous conditions » ouvre un lot de travail ; « non satisfaisant » ramène à la décision 5 (repli possible sur `opaque-ke` mono-serveur, ce qui reviendrait sur la décision 1).

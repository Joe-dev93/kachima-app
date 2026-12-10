# Banc d'essai libopaque / liboprf — KACHIMA

**Statut :** évaluation d'une implémentation externe ; aucune adoption en production.

Références épinglées pour rendre le test reproductible :

- `stef/liboprf` — commit `f925b87759d06ac97abc5b926fe0e7d0668a05ce`.
- `stef/libopaque` — commit `6e9ac92f9a2289679e04b0b0c5fdc307bb3de54e`.
- `stef/opaque-store` — commit `e624aa448f58a1e0bce614fb633c365bc428b594`.

## Pourquoi cette piste est examinée

Cette famille de bibliothèques réunit dans du code C OPAQUE, OPRF/TOPRF, 3hashTDH et des mécanismes DKG. `libopaque` expose des fonctions C de seuil pour l'enregistrement et l'authentification. Les bindings JavaScript/WebAssembly et Go ne semblent pas exposer toutes ces fonctions de seuil ; des wrappers seraient donc nécessaires.

## Résultats CI

Le job CI compile et teste les versions épinglées de liboprf et libopaque, exécute explicitement le vecteur réel 1 de RFC 9807, les tests OPAQUE standards/Munit, construit le serveur OPAQUE-Store et exécute le test KACHIMA.

La CI PR #46, run `48510325790`, a réussi. Le test KACHIMA vérifie désormais :

- l'inscription avec les trois participants ;
- l'authentification et la récupération avec chacune des trois paires possibles : (1,2), (1,3) et (2,3) ;
- le refus avec chacun des trois serveurs pris individuellement ;
- le refus d'un PIN erroné et la réussite d'une nouvelle lecture avec le PIN correct ;
- l'absence du PIN de test dans les journaux des serveurs.

Le test précédent ne vérifiait que la paire des deux premiers serveurs. La couverture actuelle corrige cette lacune en conservant les identifiants de serveur et les indices DKG originaux indépendamment de l'ordre du sous-ensemble.

Le test explicite du vecteur RFC 9807 porte uniquement sur le vecteur réel 1 ; il ne prouve pas la conformité complète à la RFC.

## Portée et limites du test de seuil

Le test utilise les versions épinglées du client et du serveur OPAQUE-Store. Depuis la PR #48 (CI `48513239647`), TP-DKG s'exécute dans un processus coordinateur Python séparé du processus client. Le client conserve le PIN, le secret d'inscription et les clés d'exportation ; le coordinateur reçoit la requête OPAQUE aveuglée, les identifiants publics, puis les enregistrements publics et blobs chiffrés nécessaires à la finalisation. Il génère et distribue encore les parts zéro 3hashTDH via le helper de référence : ce point reste non validé pour la production.

Les trois serveurs OPAQUE-Store et le coordinateur sont des processus distincts sur le même runner CI. Cela ne constitue pas trois domaines d'administration, d'identifiants, de sauvegardes et d'exploitation indépendants, et ne démontre pas un déploiement multi-hôte du coordinateur KACHIMA. Les canaux Noise_XK font partie du TP-DKG exercé, mais l'absence de toute donnée privée dans la mémoire du coordinateur n'a pas fait l'objet d'un audit indépendant.

Le test vérifie l'usage de l'`export_key` sur un blob de démonstration conservé par OPAQUE-Store. KACHIMA devra envelopper localement une clé de contenu et placer cette enveloppe dans la photo, sans stocker le blob sur le serveur.

Un PIN de quatre chiffres reste faible : si le nombre de parts serveur requis et les enregistrements associés sont compromis, une recherche hors ligne peut redevenir possible. Cette limite doit rester explicite dans le modèle de menace.

## DKG : cible et distinction des composants

La cible approuvée est TP-DKG avec trois participants et un seuil de deux (`n=3,t=2`). STP-DKG n'est pas compatible avec cette topologie : son implémentation impose `n >= 2t+1`, donc refuse 2-sur-3.

TP-DKG est non robuste : si un participant abandonne, la cérémonie échoue et doit être recommencée. Sa topologie comporte un coordinateur de confiance opérationnelle qui relaie les messages vers les pairs. Les communications pair-à-pair protégées par Noise_XK doivent être vérifiées entre processus séparés ; le coordinateur ne doit jamais recevoir une part privée en clair.

La structure `TP_DKG_PeerState.share` contient une `TOPRF_Share`. Elle ne doit pas être confondue avec `STP_DKG_PeerState.share[]`, qui contient des parts VSS auxiliaires d'un autre protocole.

La fonction 3hashTDH exige également une part de partage du secret zéro, distincte de la part TOPRF issue du DKG. La PR #50 (CI run `48550713404`) ajoute un test fonctionnel dans lequel trois processus génèrent chacun un polynôme aléatoire de seuil 2 évalué en zéro, échangent par IPC local uniquement les évaluations destinées à chaque pair, additionnent localement les contributions et ne transmettent au parent que des évaluations de groupe partielles. Les trois paires 2-sur-3 interpolent vers l'élément neutre. Cela vérifie l'algèbre du partage zéro additif, mais pas un transport réseau authentifié/chiffré ni le raccordement au serveur OPAQUE. Le helper `client.dkg` de l'exemple OPAQUE-Store continue de générer centralement `pyoprf.create_shares(bytes([0] * 32), n, threshold)` puis d'envoyer chaque part au serveur concerné ; ce mécanisme n'est pas acceptable comme conception de production sans justification et validation supplémentaires. Il faut concevoir la distribution pair-à-pair réelle, puis fournir à chaque serveur sa part locale pour `opaque_CreateRegistrationResponse_core`. Ne pas réutiliser une part VSS STP-DKG comme part zéro.

## Contrôles effectués par la CI

Le job externe doit :

1. compiler liboprf avec les options de durcissement fournies par le projet ;
2. exécuter les tests OPRF, TOPRF, DKG et Noise_XK ;
3. compiler libopaque ;
4. exécuter explicitement `opaque-tv1` (le Makefile amont ignore son code de retour dans sa cible `test`, donc la CI KACHIMA l'exécute séparément) ;
5. exécuter les tests OPAQUE classiques et Munit ;
6. construire le serveur de référence OPAQUE-Store ;
7. exécuter le test KACHIMA des trois paires 2-sur-3, des trois cas 1-sur-3, du PIN erroné, de la reprise et de l'analyse des journaux.

## Réserves

- Le README amont de libopaque référence le draft CFRG ; la conformité aux six vecteurs réels et aux trois vecteurs factices de RFC 9807 reste à établir.
- Le code amont de libopaque n'a pas reçu de commit repéré depuis juin 2025 ; l'activité, les correctifs et les dépendances doivent être réévalués.
- Les APIs de seuil nécessitent un audit de buffers, d'erreurs, de validation, de gestion des sessions et d'effacement mémoire.
- Les licences sont LGPL-3.0-or-later pour les bibliothèques C ; le paquet npm JavaScript annonce GPL-3.0. Une revue de licence est obligatoire.
- Les tests amont ne sont pas un audit cryptographique indépendant.
- Les tests actuels valident l'algèbre d'un partage zéro additif généré dans trois processus locaux, mais pas son transport réseau authentifié/chiffré ni son intégration au serveur OPAQUE. Ils ne valident pas encore l'intégration complète de 3hashTDH, le coordinateur KACHIMA séparé, trois domaines de confiance indépendants, l'enveloppe de contenu dans la photo, la persistance protégée, la rotation des parts, la révocation ou l'anti-abus en ligne.

## Étape suivante

Remplacer le coordinateur de laboratoire par un coordinateur KACHIMA dédié, avec un protocole de contrôle authentifié et une séparation d'exploitation réelle des trois pairs. Auditer les clés d'identité Noise_XK, le routage, la confidentialité des messages, la gestion des abandons et l'absence de parts privées en clair dans la mémoire et les journaux du coordinateur.

Remplacer le partage zéro centralisé du helper OPAQUE-Store par une distribution pair-à-pair authentifiée et confidentielle, sans que le coordinateur voie les parts scalaires. Le test IPC local de la PR #50 est uniquement une preuve algébrique/processus ; il ne doit pas être présenté comme un protocole réseau. Fournir ensuite à chaque serveur sa part zéro locale et sa part TOPRF issue du TP-DKG dans `opaque_CreateRegistrationResponse_core` et les fonctions d'authentification 3hashTDH, sans reconstruire la clé OPRF complète côté client ou coordinateur.

Démontrer ensuite l'enveloppement et le déverrouillage local d'une clé de contenu liée à la référence et transportée dans la photo, puis préparer la revue des contrats API. Garder le laboratoire isolé : ne pas le connecter aux routes API KACHIMA ni aux données utilisateur avant réussite des tests, validation du protocole et revue indépendante.


## Adaptateur de frontière DKG → OPAQUE (test unitaire C)

Le fichier `opaque_keygen_adapter.c` fournit un callback compatible avec `toprf_keygencb`. Il vérifie que l'indice de la part TP-DKG correspond au pair local, puis copie uniquement les 32 octets de `TOPRF_Share.value` vers le buffer scalaire demandé par libopaque. L'indice de participant n'est jamais copié dans ce buffer. Une fonction distincte refuse une part zéro 3hashTDH dont l'indice ne correspond pas au pair local.

Le test `test_opaque_keygen_adapter.c` couvre la copie exacte, les contextes absents, les indices discordants et la liaison d'indice de la part zéro. La CI compile ce test C avec avertissements traités comme erreurs.

**Limite explicite :** ce test valide uniquement l'adaptateur et les contrôles d'identité locale. Il ne lance pas TP-DKG, n'appelle pas encore `opaque_CreateRegistrationResponse_core` ou `opaque_CreateCredentialResponse_core`, ne prouve pas le transport pair-à-pair ni l'absence de part privée côté coordinateur. Le raccordement au véritable record OPAQUE et aux processus pairs reste le lot suivant. Aucune route API ni donnée utilisateur n'est concernée.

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

Le test utilise le client et le serveur de référence OPAQUE-Store épinglés dans la CI. Le client de référence joue encore le rôle de coordinateur TP-DKG. Les trois serveurs OPAQUE-Store sont trois processus locaux, mais ils ne constituent pas trois domaines d'administration, d'identifiants, de sauvegardes et d'exploitation indépendants.

Le test vérifie l'usage de l'`export_key` sur un blob de démonstration conservé par OPAQUE-Store. KACHIMA devra envelopper localement une clé de contenu et placer cette enveloppe dans la photo, sans stocker le blob sur le serveur.

Un PIN de quatre chiffres reste faible : si le nombre de parts serveur requis et les enregistrements associés sont compromis, une recherche hors ligne peut redevenir possible. Cette limite doit rester explicite dans le modèle de menace.

## DKG : cible et distinction des composants

La cible approuvée est TP-DKG avec trois participants et un seuil de deux (`n=3,t=2`). STP-DKG n'est pas compatible avec cette topologie : son implémentation impose `n >= 2t+1`, donc refuse 2-sur-3.

TP-DKG est non robuste : si un participant abandonne, la cérémonie échoue et doit être recommencée. Sa topologie comporte un coordinateur de confiance opérationnelle qui relaie les messages vers les pairs. Les communications pair-à-pair protégées par Noise_XK doivent être vérifiées entre processus séparés ; le coordinateur ne doit jamais recevoir une part privée en clair.

La structure `TP_DKG_PeerState.share` contient une `TOPRF_Share`. Elle ne doit pas être confondue avec `STP_DKG_PeerState.share[]`, qui contient des parts VSS auxiliaires d'un autre protocole.

La fonction 3hashTDH exige également une part de partage du secret zéro, distincte de la part TOPRF issue du DKG. L'exemple OPAQUE-Store la crée avec `pyoprf.create_shares(bytes([0] * 32), n, threshold)` côté client. Le rôle autorisé à générer et distribuer ces parts reste à spécifier et à valider ; il ne faut pas réutiliser une part VSS STP-DKG comme part zéro.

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
- Les tests actuels ne valident pas encore l'intégration complète de 3hashTDH, le coordinateur KACHIMA séparé, trois domaines de confiance indépendants, l'enveloppe de contenu dans la photo, la persistance protégée, la rotation des parts, la révocation ou l'anti-abus en ligne.

## Étape suivante

Construire un banc d'intégration isolé avec un processus coordinateur distinct du processus client/test et trois processus pairs OPAQUE. Vérifier les messages TP-DKG, les canaux Noise_XK pair-à-pair, l'authentification des identités, l'absence de part privée en clair côté coordinateur et le comportement en cas d'abandon. Puis raccorder les parts TOPRF et la part zéro 3hashTDH aux fonctions seuil de libopaque, sans reconstruire la clé OPRF complète côté client ou coordinateur.

Ensuite, démontrer l'enveloppement et le déverrouillage local d'une clé de contenu liée à la référence et transportée dans la photo. Garder le laboratoire isolé : ne pas le connecter aux routes API KACHIMA ni aux données utilisateur avant réussite des tests, validation du protocole et revue indépendante.

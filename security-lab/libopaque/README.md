# Banc d'essai libopaque / liboprf — KACHIMA

**Statut :** évaluation d'une implémentation externe ; aucune adoption en production.

Références épinglées pour rendre le test reproductible :

- `stef/liboprf` — commit `f925b87759d06ac97abc5b926fe0e7d0668a05ce`.
- `stef/libopaque` — commit `6e9ac92f9a2289679e04b0b0c5fdc307bb3de54e`.

## Pourquoi cette piste est examinée

Cette famille de bibliothèques réunit dans du code C :
- OPAQUE ;
- OPRF et TOPRF ;
- 3hashTDH ;
- DKG ;
- des fonctions explicites de combinaison des réponses OPAQUE en mode seuil.

La bibliothèque `libopaque` contient des fonctions C de seuil pour l'enregistrement et l'authentification. Les bindings JavaScript/WebAssembly et Go ne semblent pas exposer toutes ces fonctions de seuil ; des wrappers seraient donc nécessaires.

## Résultat CI du 6 décembre 2026

Le run `47627285551` a réussi : compilation et tests liboprf, compilation libopaque, exécution de `opaque-tv1`, tests OPAQUE standards/Munit, build OPAQUE-Store et test d'intégration 2-sur-3 avec PIN de quatre chiffres. Le test KACHIMA a vérifié deux serveurs suffisants, un serveur insuffisant, refus du mauvais PIN, réussite après une tentative erronée et absence du PIN de test dans les journaux.

## Portée et limites du test de seuil

Le test utilise le client et le serveur de référence OPAQUE-Store épinglés dans la CI. Le client pilote le TP-DKG et joue donc le rôle de tiers de confiance pendant la génération des parts. Cette architecture est uniquement un banc de validation ; elle n'est pas acceptée pour la production KACHIMA. Le test vérifie l'usage de l'`export_key` sur un blob de démonstration conservé par OPAQUE-Store ; KACHIMA devra envelopper localement une clé de contenu et placer cette enveloppe dans la photo, sans stocker le blob sur le serveur.

Un PIN de quatre chiffres reste faible : si le nombre de parts serveur requis et les enregistrements associés sont compromis, une recherche hors ligne peut redevenir possible. Le modèle de menace doit expliciter ce risque. La prochaine étape est d'évaluer un DKG distribué côté serveurs (STP-DKG), puis de l'intégrer au callback `keygen` de libopaque.

## Contrôles effectués par la CI

Le job externe doit :
1. compiler liboprf avec les options de durcissement fournies par le projet ;
2. exécuter les tests OPRF, TOPRF, DKG et Noise XK ;
3. compiler libopaque ;
4. exécuter explicitement `opaque-tv1` (le Makefile amont ignore son code de retour dans sa cible `test`, donc la CI KACHIMA l'exécute séparément) ;
5. exécuter les tests OPAQUE classiques et Munit.

Le vecteur embarqué par libopaque contient notamment les mêmes valeurs d'entrée que le vecteur réel 1 de la RFC 9807 (mot de passe, seed OPRF, clés serveur, blind registration). Le test explicite doit confirmer les sorties calculées. Ce contrôle d'un vecteur ne prouve pas à lui seul la conformité complète à la RFC.

## Réserves

- Le README amont de libopaque référence le draft CFRG ; la conformité à l'ensemble des six vecteurs réels et des trois vecteurs factices de RFC 9807 reste à établir.
- Le code amont de libopaque n'a pas reçu de commit repéré depuis juin 2025 ; liboprf est plus actif.
- Les APIs de seuil nécessitent un audit de buffers, d'erreurs, de validation, de gestion des sessions et d'effacement mémoire.
- Les licences sont LGPL-3.0-or-later pour les bibliothèques C ; le paquet npm JavaScript annonce GPL-3.0. Une revue de licence est obligatoire.
- Les tests amont ne sont pas un audit cryptographique indépendant.
- Le test de compilation et les vecteurs ne valident pas encore l'intégration de 3hashTDH avec les exigences KACHIMA, le cycle de vie, la révocation ou l'anti-abus.

## Mapping technique vers STP-DKG

Le code amont fournit une voie pour supprimer le TP-DKG piloté par le client :

- STP-DKG produit pour chaque serveur une paire de parts VSS. Dans `STP_DKG_PeerState`, `share[0]` est la part du secret DKG ; `share[1]` est la part de masquage VSS utilisée pour vérifier les engagements. Cette seconde part **n'est pas** le `zero` requis par 3hashTDH.
- Le callback `keygen` de `opaque_CreateRegistrationResponse_core` doit fournir le scalaire de la part secrète `share[0]`.
- Le paramètre `zero` de libopaque doit recevoir une part distincte d'un partage aléatoire du secret zéro, généré par `toprf_create_shares(0, n, t, ...)`. Cette valeur n'est pas un secret utilisateur ; le client peut générer puis distribuer ces parts, comme le fait l'exemple OPAQUE-Store.
- `ssid_S` est un identifiant de sous-session commun à tous les serveurs pour chaque opération OPAQUE. L'exemple le lie au message d'inscription (`alpha`) ou à la requête d'authentification (`ke1`). Il ne faut pas réutiliser l'identifiant de la cérémonie DKG comme identifiant de session OPAQUE.

**Architecture cible du laboratoire :** le client initie une cérémonie STP-DKG ; le STP relaie et diffuse les messages mais ne reçoit aucune part secrète ; chaque serveur conserve sa propre part `share[0]). Le client distribue également les parts du partage de zéro. Les serveurs utilisent ensuite ces deux éléments dans libopaque. Le client ne connaît jamais la clé OPRF complète.

La validation amont de `stp_dkg_start_stp` impose `t >= 2` et `n >= 2*t+1`. Un paramétrage 2-sur-3 est donc refusé. Le paramétrage 5/2 passe cette validation, mais le binaire de test amont `stp-dkg 5 2` segfault ensuite pendant l'initialisation des pairs. La cause n'est pas encore isolée ; il peut s'agir du harnais de test ou de la bibliothèque. **Le 5/2 n'est donc pas considéré comme validé.**

La suite amont `make test` réussit son scénario STP-DKG 9/4. Cela prouve que le code fonctionne dans ce scénario, mais pas que les autres tailles sont fiables. L'intégration STP-DKG + libopaque reste à réaliser. Si KACHIMA veut absolument limiter le service à trois nœuds, il faudra évaluer un autre DKG compatible 2-sur-3 ; le TP-DKG de l'exemple reste une solution de laboratoire uniquement.

## Étape suivante

Isoler le segfault du scénario STP-DKG 5/2 ou sélectionner un paramétrage amont réellement testé (le scénario 9/4 de la suite passe), puis intégrer ses parts au callback `keygen` de libopaque. Ensuite, tester l'enveloppement local d'une clé de contenu dont l'enveloppe est intégrée à la photo. Ne pas relier ce laboratoire à l'API KACHIMA ni aux données utilisateur avant validation.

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

Le run `47628081264` a réussi : compilation et tests liboprf, compilation libopaque, exécution de `opaque-tv1`, tests OPAQUE standards/Munit, build OPAQUE-Store et test d'intégration 2-sur-3 avec PIN de quatre chiffres. Le test KACHIMA a vérifié deux serveurs suffisants, un serveur insuffisant, refus du mauvais PIN, réussite après une tentative erronée et absence du PIN de test dans les journaux.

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
- Le paramètre `zero` de libopaque doit recevoir une part distincte d'un partage aléatoire du secret zéro, que `toprf_create_shares(0, n, t, ...)` sait générer. Cette valeur n'est pas la clé OPRF ; toutefois, le choix de l'entité qui génère et distribue ces parts n'est pas validé pour KACHIMA. L'exemple OPAQUE-Store laisse le client le faire, mais ce rôle doit être évalué séparément au regard du protocole 3hashTDH et des exigences d'absence de tiers de confiance client.
- `ssid_S` est un identifiant de sous-session commun à tous les serveurs pour chaque opération OPAQUE. L'exemple le lie au message d'inscription (`alpha`) ou à la requête d'authentification (`ke1`). Il ne faut pas réutiliser l'identifiant de la cérémonie DKG comme identifiant de session OPAQUE.

**Architecture candidate à démontrer :** les pairs serveur exécutent la cérémonie STP-DKG et conservent chacun leur propre `share[0]` ; aucun client ne joue le rôle de dealer pour la clé OPRF complète. Le rôle exact du coordonnateur STP (authentification, relais, disponibilité, censure et visibilité des messages) doit être examiné avant d'affirmer qu'il ne fait pas partie du domaine de confiance. Les parts du partage de zéro utilisées par 3hashTDH sont générées et distribuées par un mécanisme distinct, encore à spécifier ; elles ne doivent pas être attribuées au client par simple reprise de l'exemple OPAQUE-Store. Chaque serveur doit fournir à libopaque sa part DKG et la part zéro de même index, avec un `ssid_S` partagé et propre à l'opération OPAQUE. Le client ne doit jamais connaître la clé OPRF complète.

La validation amont de `stp_dkg_start_stp` impose `t >= 2` et `n >= 2*t+1`. Un paramétrage 2-sur-3 est donc refusé. Le scénario de laboratoire 5/2 fonctionne désormais dans la CI lorsque le processus reçoit `ulimit -s 1966000`, la limite de pile déjà employée par le test amont 9/4. Sans cette limite, la CI avait terminé le scénario 5/2 par un segfault (code 139). Avec la limite augmentée, le harnais a atteint son marqueur de succès (`ewige blumenkraft!!5!`) et n'a signalé aucun cheater. La correction est couverte par la CI PR `47628629695` et la CI post-fusion `47629016994`.

Ce résultat confirme que le plantage observé dans le runner était lié à la limite de pile du harnais d'essai, pas qu'un déploiement STP-DKG de production est opérationnel. Le test amont simule les cinq pairs et le coordonnateur STP dans un seul processus, avec transport en mémoire ; aucune communication entre serveurs indépendants n'est encore démontrée. Le 5/2 reste un paramétrage de laboratoire, pas un choix d'architecture de production. La bibliothèque impose toujours `t >= 2` et `n >= 2*t+1`, donc refuse 2-sur-3. Si KACHIMA doit tenir sur trois nœuds, un autre DKG compatible devra être évalué.

## Étape suivante

Construire un banc d'intégration isolé sans tiers de confiance client pour la génération de la clé OPRF. Étudier les hypothèses de confiance et le rôle du coordonnateur STP, puis connecter le scalaire de `STP_DKG_PeerState.share[0]` au callback `keygen` de `opaque_CreateRegistrationResponse_core`. Le paramètre `zero` de 3hashTDH nécessite une part distincte issue d'un partage aléatoire du secret zéro, avec un index correspondant à la part DKG ; `share[1]` n'est pas cette part zéro. Le protocole doit également fournir un `ssid_S` commun et unique à chaque opération OPAQUE. Tester l'inscription et l'authentification avec le même seuil, le refus sous le seuil, les participants indisponibles/malveillants et l'absence de reconstruction de la clé complète côté client. Garder la génération/distribution du partage de zéro et le transport hors de toute décision de production tant que leurs propriétés ne sont pas démontrées. Ne pas relier ce laboratoire à l'API KACHIMA ni aux données utilisateur.

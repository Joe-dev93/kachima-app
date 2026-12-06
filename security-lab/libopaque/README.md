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

Le run `47625897633` a réussi pour les deux dépôts épinglés : compilation et tests liboprf, compilation libopaque, exécution de `opaque-tv1`, tests OPAQUE standards et Munit. Le test de seuil 3hashTDH reste à écrire ; ne pas confondre ce succès de build avec une validation de l'extension seuil.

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

## Étape suivante après réussite du build

Écrire un test C dédié au flux OPAQUE à seuil 2-sur-3 :
- inscription sur trois participants ;
- combinaison des réponses d'inscription ;
- authentification avec deux participants disponibles ;
- récupération du même `export_key` côté client ;
- échec avec un mauvais code ;
- vérification qu'une seule part ne suffit pas ;
- aucun secret brut dans les journaux.

Ne pas relier ce laboratoire à l'API KACHIMA ni aux données utilisateur.

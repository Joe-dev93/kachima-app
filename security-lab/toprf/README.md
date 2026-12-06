# Banc d'essai TOPRF — KACHIMA

**Statut :** laboratoire isolé, non destiné à la production.

Ce module vérifie le comportement de la brique TOPRF fournie par `github.com/bytemare/voprf` :

- n'importe quelle paire de parts sur trois reproduit l'évaluation OPRF de référence ;
- les trois parts reproduisent également l'évaluation ;
- une seule part ne reproduit pas l'évaluation complète.

## Limites importantes

- La clé globale est découpée avec un dealer centralisé via `secret-sharing.Shard`. C'est uniquement un raccourci de test ; ce n'est pas le protocole de génération distribuée de clés requis en production.
- Les participants sont simulés dans un seul processus. Ce test ne démontre donc pas l'isolation de trois domaines de confiance.
- Ce module ne met pas encore en œuvre OPAQUE, l'authentification réseau, le DKG, les limites d'essais, la révocation ou le déverrouillage d'un message.
- Le test d'une part ne constitue pas une preuve cryptographique de sécurité. Il vérifie uniquement que l'API TOPRF ne reconstitue pas l'évaluation de référence avec une seule part dans ce scénario.
- Aucun code d'accès utilisateur, photo, message ou secret KACHIMA réel n'est utilisé.

## Exécuter

```sh
go test ./...
```

La version de Go et les dépendances sont épinglées dans `go.mod`. Le résultat doit être confirmé par la CI GitHub avant de considérer ce lot comme terminé.

## Étape suivante

Après validation de ce test de primitive, étudier le DKG distribué puis l'intégration de cette évaluation TOPRF aux étapes OPRF d'OPAQUE RFC 9807. L'implémentation actuelle de `bytemare/opaque` effectue directement l'évaluation OPRF dans ses fonctions serveur ; une intégration à seuil n'est donc pas un simple branchement de configuration. Ne pas modifier la bibliothèque cryptographique ni écrire de protocole maison sans revue dédiée.

# Banc d'essai DKG — KACHIMA

**Statut :** laboratoire isolé, non destiné à la production.

Ce module vérifie une cérémonie DKG à trois participants avec seuil deux, au moyen de `github.com/bytemare/dkg` :

- chaque participant démarre et publie ses données de premier tour ;
- chaque participant traite l'ensemble des données du premier tour ;
- les messages du second tour sont remis uniquement à leur destinataire ;
- chaque participant finalise sa part ;
- les trois parts aboutissent à la même clé publique de groupe ;
- le registre des parts publiques valide les engagements.

## Limites importantes

- Les trois participants sont simulés dans un seul processus. Le test ne démontre pas l'isolation réseau, système ou administrative de trois opérateurs.
- Les messages de second tour contiennent des parts secrètes : en production, ils doivent être transmis uniquement au destinataire prévu sur un canal authentifié et confidentiel, jamais diffusés ni journalisés.
- Aucune reconstruction de la clé secrète de groupe n'est effectuée, y compris dans le test d'interopérabilité TOPRF.
- Le test DKG/TOPRF vérifie que chacun des trois sous-ensembles 2-sur-3 produit la même évaluation aveuglée et qu'une seule part ne suffit pas.
- Ce laboratoire ne met pas encore en œuvre OPAQUE, le transport réseau, la rotation des parts ou la reprise après panne.
- Le test d'interopérabilité DKG/TOPRF ci-dessous vérifie explicitement la compatibilité des versions Go résolues, des types de parts et des encodages. Une réussite ne valide pas à elle seule OPAQUE ni le déploiement multi-opérateurs.

## Exécuter

```sh
go test ./...
```

La version Go est fixée à 1.26.3 dans `go.mod`.

## Étape suivante

Le premier test d'interopérabilité DKG/TOPRF est ajouté dans `dkg_test.go`. Il doit passer en CI avant toute étape suivante. Ensuite, étudier le raccordement OPAQUE et le partage distinct `zero` nécessaire à 3hashTDH, sans reconstruire la clé secrète dans un coordinateur.

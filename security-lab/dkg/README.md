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
- Aucune reconstruction de la clé secrète de groupe n'est effectuée.
- Ce laboratoire ne met pas en œuvre TOPRF, OPAQUE, le transport réseau, la rotation des parts ou la reprise après panne.
- Les dépendances DKG et TOPRF sont maintenues dans des modules séparés tant que leur compatibilité n'est pas démontrée : les versions examinées de `ecc` ne sont pas compatibles au niveau de l'API.

## Exécuter

```sh
go test ./...
```

La version Go est fixée à 1.26.3 dans `go.mod`.

## Étape suivante

Comparer les sorties DKG avec les exigences d'entrée de TOPRF, puis choisir une combinaison de versions compatible ou une implémentation maintenue qui fournisse l'intégration sans modifier les primitives cryptographiques. Ne pas reconstruire la clé secrète dans un coordinateur.

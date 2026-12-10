# Banc d'essai DKG — KACHIMA

**Statut :** laboratoire isolé, non destiné à la production.

Ce module vérifie une cérémonie DKG à trois participants avec seuil deux, au moyen de `github.com/bytemare/dkg` :

- chaque participant démarre et publie ses données de premier tour ;
- chaque participant traite l'ensemble des données du premier tour ;
- les messages du second tour sont remis uniquement à leur destinataire ;
- chaque participant finalise sa part ;
- les trois parts aboutissent à la même clé publique de groupe ;
- le registre des parts publiques valide les engagements.

## Interopérabilité DKG / TOPRF

Le DKG récent dépend d'`ecc v0.10.0`, tandis que le TOPRF épinglé dépend d'`ecc v0.9.0`. Ces versions ne peuvent pas être chargées ensemble dans le même graphe de dépendances Go : les signatures d'API diffèrent.

Le test d'interopérabilité utilise donc deux modules Go isolés :
- `cmd/export` produit les trois parts DKG encodées ;
- `security-lab/toprf/cmd/verify-dkg-import` décode ces parts avec les dépendances TOPRF ;
- la CI relie les deux commandes par un pipe standard, sans fichier temporaire ni affichage du contenu secret dans les logs.

Le vérificateur contrôle les identifiants, le groupe, les clés publiques et engagements VSS, puis teste les trois sous-ensembles 2-sur-3. Ils doivent produire la même évaluation TOPRF ; une seule part ne doit pas suffire. Aucune clé secrète de groupe n'est reconstruite.

Ce pont d'encodage est un test de compatibilité, pas une architecture de transport de production.

## Limites importantes

- Les trois participants sont simulés dans un seul processus. Le test ne démontre pas l'isolation réseau, système ou administrative de trois opérateurs.
- Les messages de second tour contiennent des parts secrètes : en production, ils doivent être transmis uniquement au destinataire prévu sur un canal authentifié et confidentiel, jamais diffusés ni journalisés.
- Aucune reconstruction de la clé secrète de groupe n'est effectuée.
- Ce laboratoire ne met pas encore en œuvre OPAQUE, le transport réseau, la rotation des parts ou la reprise après panne.

## Exécuter

```sh
go test ./...
```

La version Go est fixée à 1.26.3 dans `go.mod`.

## Étape suivante

Après réussite du test DKG/TOPRF, étudier l'intégration OPAQUE et le partage distinct `zero` requis par 3hashTDH, sans reconstruire la clé secrète dans un coordinateur.

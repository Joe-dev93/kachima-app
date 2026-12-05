# Identité visuelle de KACHIMA

Ce dossier regroupe les éléments graphiques de KACHIMA : logo, couleurs, typographie et maquettes des interfaces.

## Direction artistique retenue

**Concept : œil + cadenas — Cyber Luxury**

- Fond : noir profond / bleu nuit.
- Accent principal : cyan électrique.
- Accent secondaire : or lumineux.
- Symbole : un œil stylisé intégrant un cadenas.
- Ambiance : audacieuse, technologique, premium et discrète.
- Signature : « La confidentialité en image ».

## Prototypes

### Écran d'accueil
- [Prototype vectoriel de l'écran d'accueil — V1](prototypes/accueil-kachima-v1.svg)
- Deux actions principales : « Créer un message secret » et « Lire un message ».
- Paramètres accessibles en haut à droite.

### Création d'un message secret
- [Prototype vectoriel de création — V1](prototypes/creation-message-kachima-v1.svg)
- Sélection d'une photo depuis la galerie ou l'appareil photo.
- Rédaction d'un message limité à 500 caractères.
- Action principale : « Préparer mon message secret ».

Les fichiers SVG sont des premières interprétations vectorielles et modifiables de la direction graphique. Ce sont des maquettes, pas des interfaces fonctionnelles. Les dimensions, espacements, textes et détails pourront évoluer après validation des écrans.

### Code confidentiel
- [Prototype vectoriel du code confidentiel — V1](prototypes/code-confidentiel-kachima-v1.svg)
- Présentation du code à 4 chiffres et indication de son affichage temporaire de 5 secondes.
- Maquette illustrative : le code réel et le compte à rebours seront générés par l'application, jamais inscrits dans le fichier graphique.

## Règle de conception

Conserver le même langage visuel sur les futurs écrans : fond sombre, cyan et or en accents, emblème œil-cadenas et contrastes assurant une bonne lisibilité.


### Message secret prêt / partage
- [Prototype vectoriel de l'écran « Message secret prêt » — V1](prototypes/message-secret-pret-kachima-v1.svg)
- Confirmation visuelle que la photo est préparée avec un message chiffré et dissimulé.
- Code masqué dans la maquette : le code réel est généré dynamiquement et communiqué séparément.
- Partage prévu via le mécanisme de partage du système, avec la photo et le lien du lecteur Web KACHIMA.
- Les logos et destinations de plateformes illustrent les options possibles ; leur disponibilité dépend du téléphone et des applications installées.


## Lecteur Web — destinataire

### Ouverture et sélection de la photo
- [Prototype vectoriel du lecteur Web — écran d'ouverture V1](prototypes/lecteur-web-ouverture-kachima-v1.svg)
- Le destinataire accède au lecteur dans son navigateur, sans compte ni installation de KACHIMA.
- Il sélectionne la photo reçue depuis sa galerie ou ses fichiers.
- Les étapes suivantes sont la saisie du code confidentiel, la révélation temporaire du message et son expiration.
- Maquette illustrative : la sélection de fichier et le traitement cryptographique seront implémentés dans le lecteur Web.


### Déverrouillage du lecteur Web
- [Prototype vectoriel de l'écran de saisie du code — V1](prototypes/lecteur-web-code-kachima-v1.svg)
- Saisie du code à quatre chiffres communiqué séparément.
- Clavier numérique, effacement et validation.
- Le compte à rebours de lecture de 15 secondes concerne l'affichage du message après déchiffrement réussi ; il ne démarre pas à la saisie du code.
- Maquette illustrative : les contrôles et la vérification du code seront implémentés dans le lecteur Web.

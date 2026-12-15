# Architecture fonctionnelle de KACHIMA — V1

**Statut :** base de travail à valider avant le développement.  
**Périmètre :** création d'un message secret dans une image, partage via des plateformes tierces, lecture dans un navigateur.

## 1. Principe directeur

KACHIMA n'est pas une messagerie. L'application ne gère ni conversations, ni carnet de contacts, ni fil de discussion. Elle prépare un contenu confidentiel que l'utilisateur partage lui-même avec les applications déjà présentes sur son appareil.

Deux expériences sont prévues :

- **KACHIMA Mobile — expéditeur :** prépare la photo porteuse, chiffre le message et déclenche le partage.
- **KACHIMA Web Reader — destinataire :** ouvre le lien dans son navigateur, importe la photo et saisit le code communiqué séparément. Aucune installation ni création de compte ne doit être nécessaire pour lire.

## 2. Parcours fonctionnel de l'expéditeur

1. Ouvrir KACHIMA et choisir « Créer un message secret ».
2. Sélectionner ou prendre une photo.
3. Rédiger un message de 140 octets UTF-8 maximum (valeur provisoire, voir ADR-005).
4. Générer les éléments cryptographiques et intégrer le contenu chiffré à l'image.
5. Vérifier que l'image produite contient bien le paquet secret.
6. Afficher le code d'accès à quatre chiffres pendant cinq secondes. L'utilisateur doit pouvoir le mémoriser ou le communiquer séparément.
7. Afficher l'écran « Message secret prêt ».
8. Ouvrir le partage natif du téléphone pour transmettre la photo et le lien du lecteur Web par l'application choisie par l'utilisateur.

Le code ne doit pas être ajouté automatiquement au même partage que la photo. Il est communiqué par un canal séparé, au choix de l'expéditeur.

## 3. Parcours fonctionnel du destinataire

1. Recevoir la photo et le lien du lecteur Web.
2. Ouvrir le lien dans un navigateur courant, sans compte ni installation.
3. Choisir la photo reçue depuis les fichiers ou la galerie.
4. Saisir le code à quatre chiffres.
5. Vérifier le code et tenter l'extraction/déchiffrement.
6. En cas de succès, afficher le message pendant 15 secondes.
7. À l'expiration, masquer le message et remettre l'interface dans un état neutre.

En cas d'image invalide ou de code incorrect, afficher un message générique qui ne révèle pas inutilement si une image contient un message secret.

## 4. Les trois blocs de l'architecture

### A. Application mobile

Responsabilités :
- interface de création ;
- accès à la caméra et à la photothèque avec autorisation ;
- préparation du message ;
- chiffrement et insertion dans l'image ;
- génération et affichage temporaire du code ;
- partage natif de la photo et du lien du lecteur.

### B. Lecteur Web

Responsabilités :
- chargement depuis un lien public ;
- sélection locale de l'image ;
- saisie du code ;
- extraction et déchiffrement ;
- affichage temporaire de 15 secondes ;
- nettoyage de l'état mémoire de l'interface à la fermeture ou à l'expiration, dans la mesure permise par le navigateur.

Le traitement de l'image et du texte déchiffré doit, autant que possible, rester dans le navigateur. La photo et le message en clair ne doivent pas être téléversés sur le serveur dans l'architecture cible.

### C. Service minimal de sécurité (principe accepté)

Le principe d'un service serveur minimal est accepté. Il contrôle les tentatives et autorise le déverrouillage, sans transporter ni stocker les photos ou les messages. Il ne devient ni une messagerie ni un hébergement de contenu. Voir [ADR-001 — Service minimal de sécurité](decisions/ADR-001-service-securite-minimal.md).

## 5. Données et flux

| Élément | Où il est créé/utilisé | Destination prévue |
|---|---|---|
| Photo originale | Téléphone de l'expéditeur | Partage par l'utilisateur |
| Message en clair | Application mobile | Ne quitte pas l'appareil |
| Message chiffré | Application mobile | Intégré à l'image |
| Code à 4 chiffres | Application mobile | Communiqué séparément |
| Photo porteuse | Appareil de l'expéditeur | Application tierce, puis appareil du destinataire |
| Photo importée | Navigateur du destinataire | Traitement local |
| Message déchiffré | Navigateur du destinataire | Affichage temporaire local |
| Métadonnées techniques éventuelles | Service minimal, si retenu | Strictement minimisées |

## 6. Règles fonctionnelles déjà retenues

- Le destinataire n'a pas à installer KACHIMA.
- Aucun compte destinataire n'est requis pour le parcours de lecture.
- La limite du message est de 140 octets UTF-8 dans l'application Android (provisoire, voir ADR-005) ; la règle partagée `@kachima/core` reste à aligner.
- Le code est composé de quatre chiffres et affiché cinq secondes côté expéditeur.
- Le message déchiffré est affiché quinze secondes.
- Le partage passe par les applications tierces et le mécanisme de partage du système.
- KACHIMA ne crée pas de service de messagerie.
- L'idée d'ajouter un chiffre aléatoire lors d'une nouvelle tentative de lecture est conservée comme exigence à étudier, sans la considérer comme une protection cryptographique suffisante.

## 7. Points de sécurité à résoudre avant de coder

### Code à quatre chiffres

Un code à quatre chiffres ne possède que 10 000 possibilités. Il ne doit donc jamais être utilisé directement comme clé de chiffrement. Un simple dérivé lent (KDF) ne suffit pas à empêcher durablement une attaque hors ligne : un attaquant qui possède l'image et son contenu chiffré pourrait tester les 10 000 codes.

Il faut décider d'un mécanisme qui empêche ou limite réellement les essais, par exemple une validation en ligne strictement limitée, ou un secret aléatoire additionnel. Cette décision a des conséquences sur la disponibilité hors ligne et sur le niveau de confiance accordé au serveur.

### Chiffrement

AES-256-GCM est une piste pour le chiffrement authentifié. La génération des nonces, la dérivation et la gestion des secrets, les erreurs et la rotation éventuelle doivent être spécifiées avant implémentation.

### Stéganographie et plateformes tierces

WhatsApp, Telegram, X, TikTok et d'autres services peuvent redimensionner, recomprimer ou transformer les images. Il ne faut pas promettre que le message survivra à tous les parcours de partage.

Il faudra définir les formats et tailles pris en charge, détecter les images altérées, puis réaliser une matrice de tests réels par plateforme et par mode de partage. Les éventuels modes sans perte et robuste seront évalués séparément.

### Lecture temporaire

L'expiration après quinze secondes masque le message dans l'interface ; elle ne peut pas empêcher une capture d'écran, une photographie de l'écran, une copie préalable du fichier ou une conservation par un navigateur compromis. Le produit doit présenter cette fonction comme une durée d'affichage, pas comme une garantie d'effacement absolu.

## 8. Décisions techniques encore ouvertes

Aucune technologie ne doit être considérée comme définitivement choisie tant que ces points n'ont pas été comparés :

1. technologie de l'application mobile et stratégie iOS/Android ;
2. technologie du lecteur Web et navigateurs minimums ;
3. protocole exact de vérification du code et de remise du secret par le service minimal ;
4. format du paquet secret intégré à l'image ;
5. stratégie de stéganographie et tolérance à la recompression ;
6. politique de limitation des tentatives et de durée de validité ;
7. politique de suppression des données temporaires.

## 9. Critères d'acceptation du premier prototype

Le premier prototype technique devra démontrer, avant toute promesse de compatibilité générale :

- qu'un expéditeur peut préparer une image porteuse ;
- que le destinataire peut ouvrir le lecteur dans un navigateur sans installer l'application ;
- que le bon code permet de retrouver le texte ;
- qu'un mauvais code ne révèle pas le texte ;
- que le message s'affiche quinze secondes puis disparaît de l'interface ;
- que le fichier image et le texte en clair ne sont pas envoyés au serveur dans le scénario de traitement local ;
- que les transformations d'image sont détectées et que les limites sont clairement signalées.

---
Ce document formalise le périmètre et les sujets à trancher. Il ne constitue pas encore une spécification cryptographique finale ni une garantie de sécurité.

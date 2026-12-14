# Spécification de liaison entre la photo, le paquet protégé et la référence Reader

**Statut :** document de cadrage technique — proposition non validée, non implémentable en production.  
**Base :** `main` après fusion des PR #38 et #39 (commit `bd70c24d398f9d0dd12b98cfa9521263d7bb0073`).  
**Périmètre :** exigences de format, liaison logique avec `/read/:reference`, comportement face aux transformations d'image et critères de test.  
**Hors périmètre :** choix d'algorithmes, paramètres cryptographiques définitifs, format binaire final, code de stéganographie et activation API.

## 1. Objectif produit

L'expéditeur doit partager, depuis les plateformes habituelles, une image contenant un paquet protégé et un lien KACHIMA de la forme `/read/:reference`. Le destinataire ouvre ce lien dans un navigateur sans installer l'application, puis saisit le code à quatre chiffres reçu séparément.

La référence est un identifiant de routage et de recherche du message. **Elle n'est jamais une preuve d'autorisation et ne doit jamais suffire à déchiffrer le contenu.**

Le serveur ne reçoit et ne conserve ni l'image, ni le paquet secret, ni le texte clair, ni le PIN en clair, ni une clé de déchiffrement en clair.

## 2. Invariants obligatoires

1. Le paquet protégé est produit côté expéditeur et reste dans l'image partagée ; aucun upload de la photo vers l'API KACHIMA n'est requis.
2. Le contenu est chiffré avant son insertion dans l'image. La stéganographie n'est qu'un mécanisme de transport/masquage, jamais un mécanisme de confidentialité.
3. Le PIN n'est jamais inclus dans l'image, les métadonnées EXIF, le nom de fichier, l'URL, les journaux ou les requêtes.
4. L'image ne contient pas l'export key, le secret OPRF serveur, une part de clé serveur, ni une clé de contenu en clair.
5. Les paramètres publics nécessaires au décodage et au déchiffrement sont versionnés et validés strictement ; ils ne sont pas assimilés à des secrets.
6. La référence publique ne confère aucun droit. L'autorisation est obtenue séparément auprès du service, après preuve cryptographique conforme au protocole approuvé.
7. Le lecteur vérifie que le paquet extrait correspond à la référence ouverte avant de demander ou d'utiliser le matériel de déverrouillage.
8. Les échecs de référence, de paquet, de preuve, d'expiration ou de révocation ne doivent pas révéler d'information exploitable sur l'existence d'un message.
9. L'interface masque le contenu après 15 secondes, sans promettre l'effacement de captures, copies, caches ou données déjà contrôlées par le destinataire.

## 3. Modèle logique du paquet — non normatif

Le paquet devra être un conteneur versionné, indépendant du format d'image hôte. Il devra au minimum pouvoir représenter :

- un identifiant de format et une version ;
- un identifiant de suite cryptographique, uniquement parmi les suites explicitement approuvées ;
- les paramètres publics de dérivation/enveloppe requis par le protocole approuvé ;
- une clé de contenu aléatoire sous forme enveloppée, jamais en clair ;
- le nonce et le texte chiffré authentifié ;
- les données d'intégrité et de liaison nécessaires ;
- une longueur totale et des limites de taille permettant de rejeter les entrées malformées avant allocation excessive.

Cette liste décrit des rôles de champs, **pas un schéma binaire validé**. Les noms, types, tailles, ordre, encodage, algorithmes et paramètres restent à fixer après validation cryptographique. Aucun champ de type `accessCode`, PIN, secret OPRF ou clé privée n'est autorisé.

## 4. Liaison paquet ↔ référence Reader

La liaison doit empêcher qu'un paquet créé pour une référence soit accepté silencieusement sous une autre référence.

Exigence proposée : la référence opaque est intégrée à la vérification d'intégrité cryptographique du paquet (par exemple comme donnée associée authentifiée ou par un mécanisme équivalent approuvé). Le lecteur doit comparer la référence du lien et celle liée au paquet avant tout déverrouillage.

Cette exigence ne fixe pas encore :
- si la référence est stockée explicitement dans le paquet ou engagée sous une forme dérivée ;
- le format canonique de la référence et son encodage ;
- le mécanisme cryptographique exact de liaison ;
- la façon dont les versions futures migrent les références.

La référence ne doit pas être considérée comme secrète. Sa présence dans l'image, si elle est retenue, ne doit donc pas être présentée comme une protection d'accès.

## 5. Extraction et validation dans le Reader

Le Reader devra appliquer, dans cet ordre logique :

1. Valider le type, la signature réelle, la taille et les dimensions décodées de l'image hôte.
2. Extraire le conteneur avec des limites strictes de mémoire, de taille et de temps.
3. Valider magic, version, longueurs, champs obligatoires, encodages et absence de dépassements.
4. Vérifier la liaison entre le paquet et `/read/:reference`.
5. Vérifier l'état du message auprès du serveur et obtenir une autorisation selon le protocole approuvé.
6. Terminer localement le protocole de preuve du PIN et dériver/récupérer localement les clés nécessaires.
7. Vérifier l'authenticité du contenu avant d'afficher le moindre octet en clair.
8. Afficher pendant 15 secondes, puis retirer le contenu de l'interface et libérer les ressources locales au mieux des capacités du navigateur.

Aucune étape ne doit afficher un contenu partiellement déchiffré avant la validation d'intégrité.

## 6. Transformations des plateformes de partage

La stéganographie peut être détruite par redimensionnement, recompression JPEG, conversion de format, suppression de métadonnées, recadrage, optimisation ou capture d'écran. Le support doit donc être défini par des tests réels, plateforme par plateforme.

Le produit ne doit pas prétendre que toute image transmise par WhatsApp, Telegram, X, TikTok ou une autre plateforme conserve le paquet. Les modes d'envoi qui préservent le fichier original et ceux qui transforment l'image devront être distingués.

Critères à tester :
- transfert du fichier original sans transformation ;
- recompression JPEG avec plusieurs qualités ;
- conversion PNG/WebP/JPEG ;
- redimensionnement et recadrage ;
- suppression complète des métadonnées ;
- rotation EXIF et normalisation d'orientation ;
- capture d'écran ;
- altération volontaire du paquet ;
- image hôte valide mais paquet absent, tronqué ou falsifié.

Pour chaque mode, le résultat doit être soit une extraction et une vérification complètes, soit un échec fermé et compréhensible. Aucun fallback ne doit envoyer l'image ou le paquet au serveur.

## 7. Gestion des erreurs et des limites

- Taille maximale de fichier d'entrée : conserver la limite applicative déjà définie de 15 MiB tant qu'une décision produit ne la modifie pas.
- Dimensions décodées : respecter les limites déjà intégrées au Reader ; elles limitent l'acceptation après décodage et ne garantissent pas l'absence d'allocation mémoire pendant le décodage natif.
- Taille maximale du conteneur extrait : **à déterminer** avant le format binaire.
- Temps maximal d'extraction : **à déterminer** et à tester sur appareils Android modestes et navigateurs mobiles.
- Toute longueur incohérente, version inconnue, suite non autorisée, liaison incorrecte ou intégrité invalide entraîne un refus fermé.
- Les erreurs visibles restent génériques et ne révèlent ni l'existence d'une référence ni la validité du PIN.

## 8. Vecteurs et tests d'acceptation requis

Avant d'autoriser l'implémentation, fournir :
- vecteurs binaires valides pour chaque version de paquet ;
- vecteurs négatifs : troncature, longueur débordante, champs dupliqués, version inconnue, suite inconnue, nonce incorrect, tag invalide ;
- test d'échange de références entre deux paquets ;
- test de substitution d'image hôte ;
- test d'altération d'un bit dans le paquet ;
- tests de transformations d'image pour chaque plateforme déclarée supportée ;
- tests de limites mémoire/temps et fuzzing du parseur ;
- tests d'interopérabilité entre encodeur mobile et décodeur Web ;
- preuve qu'aucun contenu, PIN ou matériel de déverrouillage en clair n'est envoyé au serveur ou écrit dans les logs.

## 9. Décisions encore bloquantes

| Sujet | État |
|---|---|
| Algorithme AEAD, KDF et paramètres | À choisir dans le protocole cryptographique validé |
| Enveloppe de clé de contenu à partir de la clé d'exportation | Candidate, non approuvée |
| Format binaire et encodage canonique | À spécifier |
| Liaison cryptographique à la référence | Exigence définie, mécanisme à valider |
| Algorithme et capacité de stéganographie | Non choisi ; package actuel = README uniquement |
| Tolérance aux recompressions des plateformes | À mesurer ; aucune compatibilité universelle présumée |
| Limites du conteneur et temps d'extraction | À fixer par mesures et tests |
| Vecteurs d'interopérabilité mobile/Web | À produire |

## 10. Critère de sortie

Ce document ne vaut pas validation du protocole et n'autorise aucun branchement aux routes API, au repository PostgreSQL ou au parcours mobile/Reader.

Le format pourra passer au statut « validé pour prototype » uniquement lorsque :
1. le protocole PIN/OPRF/OPAQUE et le modèle de compromission auront été approuvés ;
2. les suites cryptographiques et le format du paquet seront définis ;
3. la liaison paquet-référence aura des vecteurs positifs et négatifs ;
4. les transformations des plateformes supportées auront été mesurées ;
5. les tests d'interopérabilité mobile/Web et les contrôles d'absence de secrets côté serveur seront réussis.

**Décision de sécurité : aucune primitive, topologie de seuil ou persistance de secret n'est approuvée par ce document.**

# ADR-001 — Service minimal de sécurité

- **Statut :** accepté comme principe d'architecture
- **Date :** 5 décembre 2026
- **Décision :** KACHIMA utilisera un service serveur minimal pour contrôler les tentatives d'accès et autoriser le déverrouillage, sans stocker les photos ni les messages.

## Contexte

Le code d'accès choisi pour l'expérience utilisateur comporte quatre chiffres, soit 10 000 possibilités. S'il était la seule protection d'un contenu entièrement déchiffrable hors ligne, un tiers possédant la photo pourrait tester les codes sans limite. Un KDF lent augmente le coût des essais, mais ne supprime pas cette faiblesse.

## Décision retenue

Un service minimal de sécurité sera prévu dans l'architecture. Il ne sera ni une messagerie, ni un service de transfert, ni un hébergement de contenu.

Ses responsabilités envisagées :
- enregistrer une référence aléatoire et non devinable pour chaque message ;
- contrôler la validité du code soumis ;
- appliquer une limitation des tentatives côté serveur, avec temporisation et règles anti-automatisation ;
- autoriser le déverrouillage uniquement après validation ;
- appliquer une durée de validité et un état d'accès selon les règles qui seront définies ;
- fournir au lecteur Web le matériel cryptographique nécessaire au déchiffrement après autorisation, sans recevoir l'image ni le message chiffré.

## Données exclues du serveur

Le service ne doit recevoir ni stocker :
- la photo originale ou la photo porteuse ;
- le message en clair ;
- le contenu chiffré intégré à l'image ;
- les fichiers transmis entre expéditeur et destinataire.

Le code en clair ne doit pas être conservé. Sa transmission éventuelle au service pour vérification devra être protégée par TLS, traitée en mémoire, puis écartée. La méthode exacte de vérification et de remise du secret sera spécifiée et auditée avant développement.

## Métadonnées minimales possibles

Sous réserve d'une analyse de sécurité et de confidentialité, le service pourrait conserver :
- un identifiant aléatoire à forte entropie ;
- un vérificateur de code calculé avec un secret serveur (jamais le code en clair) ;
- un secret de déverrouillage ou une clé de données protégée au repos par une clé serveur ;
- un compteur d'échecs et un état de verrouillage ;
- une date d'expiration et un état d'utilisation ;
- les informations techniques strictement nécessaires à la protection contre les abus.

Les durées de conservation, la suppression automatique et la minimisation des journaux restent à définir. Aucun journal ne doit contenir le code, la photo, le message ou les clés en clair.

## Flux cible à approfondir

1. L'application mobile prépare localement le message et son chiffrement.
2. Elle crée une référence de message et enregistre auprès du service uniquement les éléments de contrôle nécessaires.
3. Elle incorpore dans l'image les données chiffrées et la référence opaque du message.
4. Le destinataire importe la photo dans le lecteur Web.
5. Le lecteur extrait localement le paquet chiffré et la référence.
6. Le lecteur soumet la référence et le code au service via HTTPS.
7. Le service vérifie le code, applique les limites de tentatives et, si la vérification réussit, autorise l'accès au matériel de déchiffrement.
8. Le navigateur déchiffre localement le contenu extrait et affiche le message pendant quinze secondes.

Ce flux est une orientation, pas encore un protocole cryptographique final. Les détails d'authentification, de dérivation, de protection contre le rejeu, de remise des clés, de révocation et de synchronisation des états devront faire l'objet d'une spécification distincte.

## Conséquences et limites

**Avantages**
- Les essais de codes sont contrôlés en ligne et limités par le service.
- Le serveur ne voit ni la photo ni le texte du message.
- Le lecteur peut rester accessible sans compte ni installation.
- L'application conserve le rôle de préparation et le navigateur celui de lecture.

**Contraintes**
- Une connexion Internet est nécessaire au déverrouillage.
- Le service devient un composant critique à sécuriser et à surveiller.
- La disponibilité du lecteur dépend de celle du service.
- La confidentialité des métadonnées et la sécurité de la remise de clé doivent être vérifiées.

**Limite importante :** après déverrouillage, un destinataire peut toujours copier la photo, capturer l'écran ou conserver le texte. Le délai de quinze secondes limite l'affichage dans l'interface KACHIMA, mais ne garantit pas l'impossibilité de conserver le contenu.

## Points restant à décider

- durée de validité d'un message ;
- nombre d'essais et politique de verrouillage ;
- comportement après une première lecture et règle du chiffre aléatoire supplémentaire proposée ;
- mécanisme exact de protection et de remise du secret ;
- politique de révocation et suppression ;
- exigences de disponibilité, hébergement et coûts ;
- conformité et politique de confidentialité.

## Critères d'acceptation

Le service sera acceptable pour le prototype si :
- une photo et un message ne sont jamais envoyés au serveur ;
- aucun code en clair n'est stocké dans une base ou dans les journaux ;
- un code incorrect ne permet pas d'obtenir le secret de déchiffrement ;
- les tentatives sont limitées côté serveur, y compris depuis plusieurs sessions ;
- le bon code autorise le déchiffrement local dans le navigateur ;
- les données expirées ou révoquées ne permettent plus d'obtenir une autorisation ;
- les flux et les journaux sont testés pour vérifier qu'aucun contenu sensible ne fuit.

---
Cette décision valide le principe d'un service minimal. Elle ne vaut pas validation d'un protocole cryptographique ni d'une implémentation de sécurité.

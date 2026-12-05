# Spécification de sécurité — accès et déverrouillage KACHIMA

**Statut :** proposition de conception à examiner ; aucune primitive ni aucun protocole n'est encore approuvé pour implémentation.  
**Périmètre :** protection du secret embarqué dans la photo, vérification de l'accès, rôle du code à quatre chiffres et articulation avec l'autorisation serveur.  
**Règle de blocage :** ne pas modifier les DTO, les schémas HTTP, OpenAPI ou le code cryptographique avant validation de cette spécification.

## 1. Décision de sécurité à respecter

Le code d'accès brut à quatre chiffres ne doit être transmis ni à la création ni à l'autorisation. Il reste sur les appareils de l'expéditeur et du destinataire.

Le serveur ne reçoit jamais :
- la photo ;
- le paquet secret extrait ou embarqué ;
- le message en clair ;
- le code à quatre chiffres ;
- une clé de déchiffrement en clair.

Le serveur peut gérer les métadonnées, le cycle de vie, les preuves cryptographiques d'autorisation et les protections anti-abus, selon un protocole ultérieurement validé.

**Conséquence immédiate :** les contrats actuels sont incompatibles avec cette règle. `CreateMessageRequest` et son schéma exigent `accessCode` à la création ; `AuthorizeMessageRequest` et son schéma l'exigent également à la lecture. Cette contradiction est constatée, mais aucun changement de code ou de contrat n'est effectué dans cette étape.

## 2. Modèle de menace

La conception doit au minimum considérer les adversaires et événements suivants :

| Menace | Objectif de protection |
|---|---|
| Une personne récupère la photo partagée et le paquet chiffré | Ne pas permettre de retrouver le message par essais de codes hors ligne. |
| Un tiers observe le réseau | Ne pas exposer de code, secret, clé ou contenu en transit. |
| La base PostgreSQL est copiée | Ne pas fournir de vérificateur permettant une recherche exhaustive triviale du code ou la récupération du message. |
| L'API est abusée en ligne | Limiter les tentatives et l'automatisation sans révéler si une référence existe. |
| Le serveur ou un administrateur est compromis | Limiter les capacités de déchiffrement et documenter explicitement les secrets auxquels le serveur a accès. |
| Une demande est rejouée ou envoyée en parallèle | Garantir idempotence, cohérence des états et invalidation des autorisations selon le protocole. |
| Un message est expiré ou révoqué | Refuser toute nouvelle autorisation serveur après expiration ou révocation. |
| Le destinataire photographie ou copie le message affiché | Reconnaître que l'affichage temporaire ne peut empêcher une capture externe ou une copie déjà obtenue. |

Le modèle doit distinguer la confidentialité du contenu, le contrôle d'accès, la révocation côté serveur et les limites physiques d'un affichage sur un appareil contrôlé par son utilisateur.

## 3. Pourquoi le code à quatre chiffres ne peut pas être le seul secret

Un code décimal de quatre chiffres ne possède que 10 000 possibilités, soit environ 13,3 bits d'entropie maximale.

Une fonction de dérivation de clé (KDF) peut augmenter le coût de chaque essai, mais elle ne transforme pas ces 10 000 possibilités en un secret à forte entropie. Si la photo contient tout ce qui est nécessaire pour tester localement une hypothèse de code, un attaquant peut effectuer les essais hors ligne, sans limite imposée par l'API.

Un hash salé ou une KDF seuls ne résolvent donc pas le problème central. Il ne faut pas présenter une simple dérivation lente comme une protection suffisante contre l'attaque hors ligne.

## 4. Options étudiées

### Option A — Code seul, déverrouillage entièrement local

Le client dérive localement une clé à partir du code et du paquet embarqué.

- Avantage : architecture simple, serveur aveugle au code et au contenu.
- Limite rédhibitoire : si les données nécessaires à la vérification sont dans la photo, les 10 000 codes peuvent être testés hors ligne.
- Conclusion : **rejetée comme protection unique**.

### Option B — Code seul avec vérification en ligne

Le client prouve au serveur qu'il connaît le code, puis le serveur autorise une opération.

- Avantage : le serveur peut appliquer des limites de tentatives et des temporisations.
- Limite : un protocole mal conçu peut laisser un vérificateur exploitable hors ligne ; un serveur compromis ou un secret serveur exposé peut changer radicalement le risque.
- Conclusion : insuffisante sans protocole cryptographique formel, analyse des compromissions et preuve que la photo seule ne permet pas de tester les codes hors ligne.

### Option C — Secret aléatoire à forte entropie, distinct du code

Un secret aléatoire généré sur l'appareil, avec une entropie suffisante (cible de conception à étudier, par exemple 128 bits), constitue le secret cryptographique principal. Il est remis au destinataire par un canal distinct de la photo. Le code à quatre chiffres peut rester une étape ergonomique locale, mais ne doit pas être présenté comme la source de sécurité cryptographique.

- Avantage : la possession de la photo seule ne donne pas une liste de 10 000 essais permettant de retrouver le secret aléatoire.
- Avantage : le serveur n'a pas besoin de connaître le code ni le secret de déchiffrement.
- Limite : le partage d'un secret aléatoire distinct est moins simple qu'un code court ; il faut définir son format, sa remise, sa conservation et son effacement.
- Limite : si le secret est déjà remis au destinataire et que le déchiffrement est entièrement local, une révocation ultérieure côté serveur ne peut pas effacer une copie déjà reçue ni empêcher un destinataire de réutiliser un secret qu'il possède.

### Option D — Secret à forte entropie et autorisation serveur cryptographique

Le contenu est protégé par un secret à forte entropie ; le serveur contrôle séparément l'accès à un élément nécessaire au déverrouillage, sans recevoir le contenu en clair ni le code brut. Une preuve cryptographique de connaissance peut être étudiée pour le code court, avec protections anti-abus en ligne.

Des familles de protocoles comme PAKE et OPRF/VOPRF peuvent être étudiées, mais elles ne sont pas interchangeables et ne constituent pas, à elles seules, une architecture complète de chiffrement, de remise de clé et de révocation. Leur intégration doit s'appuyer sur un protocole standard adapté, des bibliothèques éprouvées et une revue indépendante. Aucune construction cryptographique maison ne doit être développée.

- Avantage : séparation possible entre possession de la photo et autorisation active du serveur.
- Avantage : le serveur peut refuser les nouvelles autorisations après révocation ou expiration.
- Limite : conception et exploitation plus complexes ; il faut analyser la compromission du serveur, de ses clés, des bases et des clients.
- Limite : la révocation ne peut pas retirer un secret ou un contenu déjà copié par un destinataire.

## 5. Orientation recommandée pour KACHIMA

La base de sécurité recommandée est **un secret aléatoire à forte entropie, indépendant du code à quatre chiffres**. Le code court ne doit jamais être l'unique facteur dont dépend la résistance au déchiffrement hors ligne.

Ensuite, il faut décider si le produit exige que le serveur puisse bloquer les nouvelles lectures après révocation. Si oui, la conception devra prévoir une autorisation serveur indispensable au déverrouillage, sans que le serveur reçoive le contenu ou la clé finale en clair. Un protocole PAKE/OPRF pourra être évalué dans ce cadre, mais uniquement après définition précise des entrées, sorties, clés détenues par chaque acteur et conséquences d'une compromission.

Cette orientation est une recommandation d'architecture, pas une validation cryptographique finale. Le choix du protocole, de la bibliothèque, des paramètres et du format des secrets nécessite une analyse technique dédiée et une revue de sécurité.

## 6. Principes de conception non négociables

1. Aucun code brut à quatre chiffres dans les requêtes API, les réponses, les logs, les traces ou les bases.
2. Aucun contenu, photo ou paquet secret transmis au serveur.
3. Aucun secret de déchiffrement final détenu en clair par le serveur.
4. La photo seule ne doit pas permettre une attaque exhaustive hors ligne du code court.
5. Les limites de tentatives côté serveur ne sont qu'une défense complémentaire ; elles ne remplacent pas la protection cryptographique contre les essais hors ligne.
6. Les réponses d'autorisation restent génériques pour ne pas révéler l'existence ou l'état sensible d'une référence.
7. Les demandes répétées, concurrentes, expirées et révoquées doivent avoir un comportement défini et testé.
8. Le serveur doit refuser les nouvelles autorisations après révocation ; il est impossible de promettre l'effacement d'une copie déjà déchiffrée ou capturée par le destinataire.
9. Les algorithmes et protocoles doivent provenir de standards et d'implémentations éprouvées ; pas de cryptographie inventée pour KACHIMA.

## 7. Parcours utilisateur déjà convenu — à préserver

Le parcours produit a déjà été défini dans les échanges précédents et ne doit pas être remis en question par la conception technique :

1. L'application génère un code confidentiel de quatre chiffres.
2. L'expéditeur transmet d'abord ce code au destinataire, via WhatsApp ou une autre plateforme existante.
3. Le destinataire doit mémoriser ce code ; son affichage côté expéditeur est temporaire.
4. L'expéditeur partage ensuite la photo contenant le paquet chiffré, accompagnée du lien vers le lecteur KACHIMA.
5. Le destinataire ouvre le lecteur Web sans installer l'application et saisit le code reçu séparément.
6. Après déchiffrement, le message est affiché pendant 15 secondes, puis disparaît de l'interface.

KACHIMA ne crée pas de messagerie et ne doit pas imposer au destinataire un deuxième secret long transmis par un canal supplémentaire. Le code à quatre chiffres et l'ordre de transmission (code d'abord, photo ensuite) sont des contraintes produit à respecter.

Le fait que le code soit communiqué séparément de la photo ne supprime pas le risque d'essais hors ligne si la photo contient à elle seule les éléments permettant de vérifier les hypothèses de code. La conception cryptographique doit donc préserver ce parcours tout en empêchant qu'une personne possédant uniquement la photo puisse tester les 10 000 codes hors ligne.

## 8. Décisions techniques restant à établir

Ces questions techniques restent ouvertes sans remettre en cause le parcours utilisateur :

- Comment permettre au destinataire de saisir uniquement le code à quatre chiffres tout en empêchant une attaque exhaustive hors ligne à partir de la photo ?
- Quel protocole standard permet une preuve de connaissance du code sans transmettre le code brut au serveur et sans exposer un vérificateur hors ligne exploitable ?
- Quel rôle le serveur doit-il jouer dans la dérivation ou l'autorisation, et quelles conséquences une compromission de ses secrets aurait-elle ?
- Une nouvelle autorisation serveur est-elle obligatoire à chaque lecture, ou le déverrouillage local doit-il fonctionner hors ligne ?
- Comment garantir le refus des nouvelles autorisations après révocation, tout en reconnaissant qu'une copie déjà déchiffrée ou capturée ne peut pas être effacée à distance ?
- Quel est le rôle exact des chiffres aléatoires supplémentaires envisagés lors de tentatives répétées ? Ce mécanisme reste une idée à spécifier, pas une fonction validée ou implémentée.

## 9. Critères d'acceptation avant développement

La spécification finale devra démontrer et documenter :

- le flux exact de création, partage, autorisation, déverrouillage et révocation ;
- les secrets générés, leur entropie, leur propriétaire et leur canal de remise ;
- les données exactes présentes dans la photo et celles conservées côté serveur ;
- pourquoi la photo seule ne permet pas de tester les codes hors ligne ;
- les capacités d'un attaquant ayant la base, les clés serveur ou le contrôle de l'API ;
- le comportement en cas de perte, rejeu, concurrence, expiration et révocation ;
- les limites précises de la révocation et de l'affichage temporaire ;
- les bibliothèques et standards retenus, ainsi que les résultats d'une revue indépendante.

Tant que ces critères ne sont pas satisfaits, ne pas modifier les DTO et schémas API, ne pas implémenter de vérificateur de code, de grant, de remise de clé ou de stockage PostgreSQL de données liées au déverrouillage.

## 10. État de la mise en œuvre existante

Les interfaces TypeScript et schémas HTTP actuels exigent encore `accessCode` à la création et à l'autorisation. Ils sont conservés provisoirement pour ne pas casser les contrats et tests existants avant validation du protocole.

Les champs `protectedUnlockMaterial`, `authorizationGrant` et `revocationCredential` restent des concepts contractuels dont la protection et la sémantique doivent être spécifiées. Leur présence dans un DTO ne signifie pas que leur sécurité est implémentée.

**Prochaine étape :** concevoir et comparer des protocoles cryptographiques qui respectent le parcours utilisateur déjà convenu, puis présenter une recommandation argumentée. Les choix produit du parcours ne sont pas à rouvrir. Après validation du protocole, réviser de façon coordonnée les contrats API, DTO, schémas, OpenAPI et tests. Ne pas développer l'orchestrateur complet ni PostgreSQL avant cette étape.

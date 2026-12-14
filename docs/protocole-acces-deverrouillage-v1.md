# Spécification de sécurité — accès et déverrouillage KACHIMA

**Statut :** décision utilisateur du 10 décembre 2026 : cible OPAQUE + OPRF à seuil 2-sur-3 sur trois serveurs indépendants approuvée. Cette approbation fixe le niveau de seuil attendu ; elle ne vaut pas adoption d'une bibliothèque, validation du DKG exact, du protocole de génération/distribution, des wrappers, du déploiement ou autorisation de mise en production.  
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

Cette option ajoute un secret distinct à transmettre au destinataire. Elle apporte une marge cryptographique, mais **elle ne respecte pas le parcours KACHIMA déjà convenu**, qui prévoit uniquement le code à quatre chiffres communiqué séparément.

- Avantage : la possession de la photo seule ne donne pas une liste de 10 000 essais permettant de retrouver un secret aléatoire de forte entropie.
- Limite produit : elle impose un deuxième secret et un canal de remise supplémentaire.
- Conclusion : **non retenue pour le parcours produit actuel**. Elle ne doit pas être réintroduite comme exigence.

### Option D — Secret à forte entropie et autorisation serveur cryptographique

Cette option combine un secret supplémentaire à forte entropie avec une autorisation serveur. Elle pourrait être pertinente dans un autre produit, mais ne répond pas à la contrainte KACHIMA actuelle puisqu'elle repose sur un secret utilisateur supplémentaire.

- Avantage : séparation possible entre possession de la photo et autorisation active du serveur.
- Limite produit : elle ajoute un secret que le destinataire devrait recevoir et conserver.
- Conclusion : **non retenue pour le parcours produit actuel**.

### Option E — OPAQUE avec clé d'exportation côté client

OPAQUE est un protocole PAKE augmenté (aPAKE) spécifié dans la RFC 9807. Il permet à un client d'utiliser un mot de passe sans le transmettre en clair au serveur. Lors de l'enregistrement, le client obtient une export_key que le serveur ne connaît pas ; lors d'une authentification ultérieure avec le même identifiant et le même mot de passe, le client retrouve cette même export_key. Le serveur conserve un enregistrement OPAQUE et participe à l'échange, mais ne reçoit pas cette clé d'exportation.

Cette propriété offre une piste qui respecte le parcours existant : le code à quatre chiffres reste le seul code saisi et communiqué par l'utilisateur ; il sert de mot de passe OPAQUE, **pas de clé de chiffrement directe**.

- Avantage : le code brut n'est pas transmis au serveur.
- Avantage : la photo peut contenir un contenu chiffré et une clé de contenu enveloppée par une clé dérivée de l'export_key. La photo seule ne contient alors pas le secret serveur OPRF nécessaire pour dériver cette clé d'enveloppe et tester les 10 000 codes hors ligne.
- Avantage : le serveur ne connaît pas l'export_key ; la clé de contenu et le message restent déchiffrés sur le client.
- Limite : l'inscription et l'authentification nécessitent un échange en ligne avec le service KACHIMA.
- Limite majeure : la RFC 9807 précise qu'une compromission complète d'un serveur unique, incluant son secret OPRF et les enregistrements, permet une recherche exhaustive hors ligne. Une base de données copiée sans le secret OPRF est un scénario différent d'une compromission complète du serveur.
- Limite : OPAQUE ne supprime pas les attaques en ligne ; le service doit limiter et comptabiliser les tentatives.
- Limite : la RFC 9807 est un document informatif de l'IRTF, pas une norme Internet sur la voie Standards Track. La bibliothèque, ses versions, son audit et son intégration Web/mobile doivent être évalués avant toute adoption.

**Statut : cible d'architecture approuvée le 10 décembre 2026 ; intégration non encore validée ni implémentée.**

## 5. Orientation technique issue de l'étude — candidate OPAQUE

La piste la plus cohérente avec les contraintes produit est **OPAQUE, avec une clé d'exportation utilisée côté client pour envelopper une clé de contenu aléatoire**. Cette architecture ne demande pas au destinataire un deuxième secret : il saisit le même code de quatre chiffres qu'il a reçu séparément.

### 5.1. Séquence proposée

**Création par l'expéditeur**

1. L'application génère le code de quatre chiffres de manière uniformément aléatoire.
2. Le client démarre un enregistrement OPAQUE pour un identifiant de credential propre au message (lié à la référence du message), en utilisant le code comme mot de passe OPAQUE. Le code est traité localement par la bibliothèque OPAQUE ; il n'est pas envoyé en clair.
3. Le serveur retourne les paramètres d'enregistrement. Le client termine l'enregistrement et obtient deux éléments distincts : une export_key côté client et un enregistrement OPAQUE à transmettre au serveur. Le serveur conserve cet enregistrement, mais ne connaît pas l'export_key.
4. Le client génère une clé de contenu aléatoire indépendante, chiffre le message localement avec un AEAD standard, puis enveloppe cette clé de contenu avec une clé dérivée de l'export_key au moyen d'une KDF standard.
5. La photo contient le texte chiffré, les paramètres nécessaires au déchiffrement, la clé de contenu enveloppée et les identifiants/version nécessaires. Elle ne contient ni le code, ni l'export_key, ni l'enregistrement OPAQUE, ni le secret OPRF du serveur.
6. L'expéditeur communique d'abord le code au destinataire par WhatsApp ou une autre plateforme existante, puis partage la photo et le lien Reader.

**Lecture par le destinataire**

1. Le destinataire ouvre le lien Reader, fournit la photo si le parcours technique l'exige, puis saisit le code mémorisé.
2. Le Reader démarre l'échange OPAQUE avec la référence du message comme identifiant de credential et le code comme mot de passe.
3. Le serveur participe à l'échange, vérifie l'authentification et l'état du message, applique les limites de tentatives et refuse si le message est expiré ou révoqué.
4. Le client termine l'échange et récupère localement la même export_key que celle obtenue par l'expéditeur à l'enregistrement.
5. Le Reader dérive localement la clé d'enveloppe, ouvre la clé de contenu, puis déchiffre le message dans le navigateur. Le message s'affiche 15 secondes ; cette durée ne peut pas empêcher une capture ou une copie par le destinataire.

### 5.2. Séparation stricte des clés

- **Code à quatre chiffres :** secret mémorisé par les deux utilisateurs ; entrée du protocole OPAQUE uniquement. Ce n'est pas une clé de chiffrement.
- **Secret OPRF serveur :** secret opérationnel conservé hors de la base applicative et protégé séparément ; il participe au calcul OPAQUE.
- **Export_key :** clé dérivée par OPAQUE et connue du client, pas du serveur ; elle sert à dériver la clé qui enveloppe la clé de contenu.
- **Clé de contenu :** valeur aléatoire créée par l'expéditeur et utilisée localement pour chiffrer le message.
- **Clé de session OPAQUE :** valeur de l'échange PAKE partagée avec le serveur ; elle ne doit **pas** être utilisée pour envelopper la clé de contenu, puisque le serveur la connaît aussi.

Le serveur conserve les métadonnées et l'enregistrement OPAQUE nécessaires au protocole. Il ne reçoit ni photo, ni paquet secret, ni texte clair, ni code brut, ni export_key, ni clé de contenu en clair.

### 5.3. Résistance selon le scénario de compromission

| Scénario | Conséquence attendue / limite |
|---|---|
| Photo seule récupérée | Pas de vérification hors ligne des 10 000 codes : la photo ne contient ni l'enregistrement OPAQUE ni le secret OPRF serveur. |
| Base applicative copiée, secret OPRF non compromis | Le risque est réduit si le secret OPRF est réellement séparé et absent des sauvegardes, journaux et environnements accessibles avec la base. Cela doit être vérifié par l'architecture d'exploitation. |
| Attaques en ligne contre un message | Toujours possibles ; chaque démarrage d'authentification doit être comptabilisé, y compris les échanges abandonnés avant confirmation finale. Des limites par message, par source et globales sont nécessaires. |
| Compromission complète d'un serveur OPAQUE unique | La RFC 9807 indique qu'un serveur compromis peut effectuer une recherche exhaustive hors ligne. Avec seulement 10 000 codes, ce risque est concret ; OPAQUE seul ne protège donc pas contre cette compromission complète. |
| Compromission d'un seul nœud d'une architecture OPRF à seuil | Une architecture multi-serveurs à seuil pourrait réduire ce risque, selon son seuil et ses hypothèses de non-collusion. Son intégration à OPAQUE doit être spécifiée et revue ; ce n'est pas une option à improviser. |

La RFC 9807 indique explicitement que l'attaque hors ligne après compromission du serveur unique est inévitable dans ce modèle, et cite les OPRF à seuil multi-serveurs comme piste pour la prévenir. Le travail TOPPSS est une référence de recherche sur les OPRF à seuil et la protection de secrets par mot de passe ; il ne constitue pas à lui seul une implémentation prête à intégrer à KACHIMA.

### 5.4. Conséquences et points à valider avant adoption

- **Connexion obligatoire :** l'enregistrement à la création et l'authentification à la lecture nécessitent le service KACHIMA en ligne. Sans réseau, le destinataire ne peut pas obtenir l'export_key par OPAQUE.
- **Tentatives :** il faut définir un budget d'essais par message, une politique de temporisation et une protection contre les attaques distribuées sans créer une possibilité triviale de blocage malveillant du destinataire.
- **Secrets serveur :** le secret OPRF doit être séparé de PostgreSQL, protégé par un composant de gestion de clés, avec accès limité et procédure de rotation. Un simple secret placé dans les variables d'environnement du même serveur applicatif ne constitue pas une séparation forte contre sa compromission.
- **Seuil multi-serveurs :** si KACHIMA doit aussi résister à la compromission complète d'un serveur, il faudra étudier une OPRF à seuil et plusieurs domaines de confiance indépendants. Cette exigence augmente nettement le coût et la complexité.
- **Bibliothèques :** opaque-ke 4.0.1 est documentée comme une implémentation Rust de la RFC 9807 ; les wrappers WebAssembly et React Native devront être évalués. L'audit NCC Group mentionné par le projet concerne une ancienne version (0.5.0), avec corrections annoncées en 1.2.0 ; il ne vaut pas audit de la version actuelle ni de l'intégration KACHIMA.
- **Statut normatif :** la RFC 9807 est informative et n'est pas une norme Internet Standards Track. Il faudra une revue indépendante du protocole complet et de l'implémentation.

**Conclusion provisoire :** OPAQUE est la meilleure candidate étudiée à ce stade pour conserver le code à quatre chiffres sans l'envoyer au serveur et empêcher les essais hors ligne à partir de la photo seule. Elle n'est pas encore validée pour la production. La décision finale dépend notamment du niveau de résistance attendu en cas de compromission du serveur et de l'acceptation d'une lecture nécessitant une connexion réseau.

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

## 8. Arbitrages techniques restant à établir

La cible OPAQUE + OPRF à seuil 2-sur-3 est approuvée par l'utilisateur. En revanche, la composition exacte (OPAQUE/TOPRF), le DKG compatible, le partage `zero` 3hashTDH, les wrappers et le modèle d'exploitation restent à démontrer avant toute implémentation de production. Les arbitrages restants portent sur le modèle de confiance et l'exploitation, pas sur le parcours utilisateur :

- KACHIMA accepte-t-il le risque résiduel d'une compromission complète d'un serveur OPAQUE unique, ou faut-il concevoir une architecture OPRF à seuil multi-serveurs pour résister à la compromission d'un seul domaine ?
- La connexion obligatoire au service KACHIMA à la création et à chaque lecture est-elle acceptable ?
- Quel budget de tentatives par message, quelle temporisation et quelle politique de récupération éviteront à la fois le brute force en ligne et le blocage malveillant d'un destinataire légitime ?
- Comment isoler le secret OPRF des bases de données, sauvegardes, journaux et environnements applicatifs ; qui peut demander une évaluation OPRF et comment ces demandes sont-elles limitées ?
- Quelle bibliothèque OPAQUE précise et quelle intégration commune Web Reader / React Native / serveur peuvent être auditées et maintenues ?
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

Les interfaces TypeScript et schémas HTTP actuels exigent encore `accessCode` à la création et à l'autorisation. Ils sont conservés provisoirement pour ne pas casser les contrats et tests existants ; ils sont incompatibles avec la règle de sécurité cible et ne doivent pas être activés en production.

Les champs `protectedUnlockMaterial`, `authorizationGrant` et `revocationCredential` restent des concepts contractuels dont la protection et la sémantique doivent être spécifiées. Leur présence dans un DTO ne signifie pas que leur sécurité est implémentée.

**Travail en cours :** revue des implémentations disponibles et préparation d'un banc d'essai OPAQUE + OPRF à seuil. La revue initiale et l'hypothèse de laboratoire 2-sur-3 sont décrites à la section 11.

**Prochaine tâche concrète :** construire un banc d'essai isolé qui exécute l'enregistrement OPAQUE et la connexion avec OPRF à seuil, puis démontre les scénarios de compromission 0/1/2 participants. Ce banc d'essai ne doit pas être branché au serveur KACHIMA ni aux données réelles.

Après réussite des tests : revue indépendante du protocole et de son implémentation ; validation des choix ; révision coordonnée des contrats API, DTO, schémas, OpenAPI et tests ; puis implémentation des services métier et raccordement PostgreSQL.

## 11. Revue des implémentations et orientation du prototype — 6 décembre 2026

### 11.1. Résultat confirmé par les spécifications

La RFC 9807 indique explicitement qu'une compromission complète d'un serveur OPAQUE unique permet une attaque exhaustive hors ligne contre le mot de passe à partir des données du serveur. Elle indique qu'une OPRF à seuil répartie entre plusieurs serveurs peut empêcher cette attaque tant que l'adversaire ne contrôle pas le seuil nécessaire, et précise que cette intégration est hors du périmètre de la RFC.

La publication TOPPSS (Jarecki, Kiayias, Krawczyk et Xu, ACNS 2017) décrit une OPRF à seuil et des constructions de partage de secret protégées par mot de passe. Un article de recherche de 2024 formalise également des constructions de PAKE augmenté à seuil, dont une composition avec OPAQUE. Ces travaux justifient un prototype, pas une adoption automatique.

### 11.2. Bibliothèques examinées

| Projet | Apport constaté | Limite pour KACHIMA |
|---|---|---|
| `@serenity-kit/opaque` | Implémentation JavaScript/WASM basée sur `opaque-ke`, ciblant RFC 9807 ; le projet publie un rapport de revue de sécurité 7ASecurity. | Modèle OPAQUE standard à serveur unique ; pas d'intégration TOPRF à seuil annoncée. Vérifier précisément la version couverte par le rapport et les surfaces Web/mobile avant adoption. |
| `github.com/bytemare/opaque` | Implémentation Go de RFC 9807 ; expose un paramètre OPRF par client. | Le code évalué effectue l'évaluation OPRF dans le serveur OPAQUE ; l'API examinée ne fournit pas une intégration TOPRF prête à l'emploi. Pas d'audit indépendant confirmé dans son README. |
| `github.com/bytemare/voprf` | Implémente RFC 9497 et annonce TOPRF selon TOPPSS. | Brique cryptographique Go distincte ; son intégration à OPAQUE, au protocole KACHIMA et à une architecture multi-domaines reste à construire et à vérifier. |
| `github.com/bytemare/dkg` | Génération distribuée de clés, sans dealer de confiance, destinée notamment aux OPRF ; seuil 2-sur-3 accepté par le DKG. | La version actuelle utilise `ecc` v0.10.0 alors que le TOPRF épinglé utilise `ecc` v0.9.0. Leur import direct dans un même graphe Go échoue à la compilation sur les signatures `HashToScalar`/`HashToGroup. Ce n'est pas la voie d'intégration retenue à ce stade. |
| `stef/liboprf` TP-DKG | DKG intégré à la famille OPRF/TOPRF ; son protocole TP-DKG accepte `2 ≤ t < n`, donc trois participants avec seuil deux. Les parts entre pairs sont transmises sur des canaux Noise_XK ; le coordinateur relaie les messages. | Protocole non robuste : l'abandon d'un participant impose de recommencer. Le coordinateur, les processus séparés et les domaines de confiance doivent être évalués ; le test amont simule tout dans un seul processus. |
| `mmou/threshold-OPAQUE` | Prototype public de seuil OPAQUE repéré pendant la recherche. | Le projet se déclare expérimental et non audité ; ne pas l'intégrer à la production. |

### 11.3. Conséquence d'architecture

OPAQUE seul ne répond pas à l'objectif renforcé de résistance à la compromission complète d'un serveur. Pour tester cet objectif, le prototype devra remplacer l'évaluation OPRF mono-serveur par une évaluation OPRF à seuil, sans modifier le code saisi par l'utilisateur ni ajouter de second secret.

Décision utilisateur du 10 décembre 2026 : **la cible KACHIMA est 2 serveurs sur 3 nécessaires à une évaluation**, avec trois domaines d'administration, d'identifiants, de sauvegardes et d'exploitation réellement indépendants. Trois processus sur la même machine ou sous le même compte administrateur ne constituent pas une séparation de confiance.

Cette approbation ne valide pas encore les mécanismes de DKG, les canaux, le coordonnateur, la disponibilité, la rotation des parts, la tolérance aux pannes, les collusions ni l'anti-abus en ligne. Ces points restent à démontrer dans le laboratoire puis dans la conception d'exploitation.

### 11.4. Tests de sécurité obligatoires du prototype

1. Enregistrement et lecture avec le même code de quatre chiffres, sans transmission du code brut.
2. Refus avec un code erroné ; aucune export_key ni clé de contenu ne doit être récupérable.
3. Copie de la photo seule : aucune vérification hors ligne des 10 000 codes.
4. Copie de la base seule : aucun test hors ligne possible sans le nombre de parts OPRF requis.
5. Compromission simulée d'un seul participant sur trois : aucun test hors ligne possible.
6. Contrôle du scénario où le seuil de participants est compromis : documenter explicitement la limite de sécurité.
7. Attaques en ligne, échanges commencés puis abandonnés, rejeu, concurrence, limitation distribuée et déni de service.
8. Révocation et expiration : aucune nouvelle autorisation après changement d'état.
9. Vérification des journaux, traces, dumps, sauvegardes et erreurs : aucun code, secret de session ou matériel de déchiffrement.
10. Mesure des performances sur navigateur et mobile, notamment du coût Argon2id et des allers-retours réseau.

### 11.5. Décision de travail

- **Cible approuvée par l'utilisateur :** OPAQUE (RFC 9807) avec OPRF à seuil 2-sur-3 sur trois serveurs indépendants, clé d'exportation conservée côté client et clé de contenu aléatoire enveloppée localement.
- **Prototype TOPRF — premier sous-lot terminé :** `security-lab/toprf` vérifie les combinaisons 2-sur-3 et 3-sur-3, ainsi que l'insuffisance d'une seule part. Les dépendances sont verrouillées et la CI `47625059987` est verte. Le test utilise `secret-sharing.Shard` avec un dealer centralisé de test ; il ne valide pas le DKG ni l'indépendance réelle des participants.
- **DKG 2-sur-3 — candidat intégré identifié :** `liboprf` fournit TP-DKG et son Makefile de tests exécute `tp-dkg 3 2`. La CI KACHIMA du 10 décembre 2026 (`48507167270`) a réussi ce test dans `make test`. Il s'agit d'une simulation TP + trois pairs dans un seul processus, avec réseau en mémoire ; elle ne démontre pas encore trois serveurs indépendants. TP-DKG est non robuste : si un pair abandonne, la cérémonie doit être recommencée. Le rôle du coordinateur et le transport Noise_XK doivent être testés entre processus séparés.
- **OPAQUE :** ensuite seulement, vérifier comment remplacer les évaluations OPRF mono-serveur dans l'implémentation OPAQUE sans modifier les étapes client RFC 9807. `@serenity-kit/opaque` reste une référence client JavaScript/WASM, sans supposer qu'il prend en charge le seuil.
- **Pas de production :** aucune bibliothèque n'est adoptée pour la production à ce stade. Le prototype doit être interopérable, testable et soumis à une revue indépendante avant de figer les contrats et d'activer les routes.
- **Prochaine tâche concrète :** remplacer le TP piloté par le client dans le test OPAQUE-Store par un coordinateur distinct, puis exécuter TP-DKG 3/2 avec trois processus pairs séparés. Vérifier l'acheminement des parts uniquement sur les canaux Noise_XK, l'absence de part en clair côté coordinateur, la tolérance d'une compromission d'un pair, et le comportement en cas d'abandon. Ensuite seulement, raccorder les parts TOPRF et la part `zero` 3hashTDH aux fonctions seuil de libopaque. Ne pas brancher ce banc d'essai au serveur KACHIMA ni aux données réelles.

## Références techniques consultées

- [RFC 9807 — OPAQUE](https://www.rfc-editor.org/rfc/rfc9807.html), notamment sections 3.2, 3.3, 9.2 et 10.11.
- [RFC 9497 — OPRF/VOPRF/POPRF](https://www.rfc-editor.org/rfc/rfc9497.html).
- [TOPPSS — Threshold OPRF](https://eprint.iacr.org/2017/363), référence de recherche pour la protection contre la compromission d'un sous-ensemble de serveurs.
- [opaque-ke 4.0.1](https://docs.rs/crate/opaque-ke/4.0.1), implémentation Rust documentée comme conforme à RFC 9807 ; version et intégration à auditer avant adoption.

## 12. Candidat intégré à évaluer : libopaque / liboprf / OPAQUE-Store — 6 décembre 2026

Une piste plus intégrée a été identifiée après la première incompatibilité de versions Go :

### 12.1. Ce que fournit la famille libopaque

- `stef/liboprf` fournit OPRF, TOPRF, 3hashTDH et des mécanismes DKG (JF-DKG et FT-Joint-DL-VSS).
- `stef/libopaque` implémente OPAQUE en C et contient des points d'entrée spécifiques au mode seuil : `opaque_CreateCredentialResponse_core`, `opaque_CombineCredentialResponses`, `opaque_RecoverCredentials_extBeta`, `opaque_CreateRegistrationResponse_core` et `opaque_CombineRegistrationResponses`.
- Les bindings JavaScript/WebAssembly et Go existent pour le parcours OPAQUE standard. Les fonctions de seuil ne sont pas toutes exposées par ces bindings : il faudrait auditer et compléter les wrappers avant de les utiliser.
- `stef/opaque-store` démontre un usage de `export_key` pour chiffrer des données récupérables par mot de passe, avec une variante OPAQUE à seuil. C'est conceptuellement proche de l'enveloppe de clé de contenu KACHIMA, sans imposer que le serveur héberge la photo ou le message.

### 12.2. Réserves bloquantes

1. Le README de `libopaque` se réfère au draft CFRG d'OPAQUE, pas explicitement à la RFC 9807 publiée en juillet 2025. Le vecteur embarqué testé contient les valeurs du vecteur réel 1 de la RFC 9807 et son exécution passe ; cela confirme ce vecteur, mais pas les six vecteurs réels, les trois vecteurs factices ni toute la conformité.
2. Le dernier commit repéré de `libopaque` date du 24 juin 2025. L'activité, les correctifs, les dépendances et la maintenance doivent être évalués.
3. La bibliothèque C principale est LGPL-3.0-or-later ; le paquet npm JavaScript annonce GPL-3.0. Il faut vérifier les licences de chaque composant et l'impact sur la distribution KACHIMA avant toute adoption.
4. Les fonctions C de seuil ne sont pas toutes exposées dans les wrappers Go/JavaScript actuels. Une couche native/FFI ou des wrappers dédiés seraient nécessaires, avec gestion stricte des buffers secrets et de leur effacement.
5. Aucune revue indépendante récente de cette combinaison précise OPAQUE + 3hashTDH + DKG n'a été confirmée pendant cette première inspection. Le nom du protocole ou l'existence de tests ne remplace pas un audit.

### 12.3. Conséquence pour KACHIMA

Cette piste est plus directement intégrée que l'assemblage séparé de `bytemare/dkg` et `bytemare/voprf`, dont les versions examinées de `ecc` ne peuvent pas être compilées ensemble dans le même graphe Go. La présence de TP-DKG 3/2 en amont en fait un candidat de laboratoire pertinent, pas encore une architecture de production choisie.

Le modèle fonctionnel à tester reste :
- le code de quatre chiffres est utilisé uniquement côté client dans le PAKE ;
- l'expéditeur et le destinataire obtiennent le même `export_key` après enregistrement/connexion ;
- l'expéditeur dérive localement une clé d'enveloppement et chiffre une clé de contenu aléatoire avec celle-ci ;
- la photo transporte le message chiffré et la clé de contenu enveloppée ;
- le destinataire récupère l'`export_key` par le protocole, ouvre localement l'enveloppe, puis déchiffre le message dans le navigateur ;
- le serveur ne reçoit ni photo, ni message, ni clé de contenu, ni code brut. Il ne conserve que les enregistrements OPAQUE et métadonnées nécessaires au contrôle.

Le modèle ci-dessus est une hypothèse de flux à valider avec les fonctions exactes de la RFC 9807 et le mode seuil ; il ne constitue pas encore le protocole final.

### 12.4. Résultats des bancs d'essai

Le job CI complet `47628081264` a réussi sur les commits amont épinglés :
- compilation et tests de `liboprf`, y compris OPRF/TOPRF/DKG ;
- compilation de `libopaque` ;
- exécution explicite de `opaque-tv1`, avec succès sur le vecteur réel 1 de RFC 9807 ;
- tests OPAQUE standards et Munit ;
- build du serveur de référence OPAQUE-Store et tests amont ;
- test KACHIMA spécifique avec PIN aléatoire de quatre chiffres.

**Résultat du test KACHIMA :** inscription avec trois participants ; récupération de la donnée protégée avec deux serveurs sur trois ; refus avec un seul serveur ; refus d'un PIN erroné ; nouvelle lecture correcte après une tentative erronée ; aucun PIN de test trouvé dans les journaux des serveurs.

**Couverture complémentaire des sous-ensembles 2-sur-3 — PR #46 :** le test KACHIMA a été étendu et la CI `48510325790` a réussi. Les trois paires possibles (`1+2`, `1+3`, `2+3`) réussissent désormais l'authentification et la récupération ; chacun des trois serveurs pris isolément est refusé. Les identifiants de serveur et les indices de participants DKG restent stables indépendamment de l'ordre du sous-ensemble. Cela corrige une lacune du test précédent, qui ne vérifiait que la paire des deux premiers serveurs. Cette validation reste un test de laboratoire avec trois processus OPAQUE-Store locaux et le client de référence comme coordinateur TP-DKG ; elle ne démontre ni trois domaines d'administration indépendants, ni le coordinateur KACHIMA de production.

Ce test valide un flux d'intégration de référence et l'usage de l'`export_key`. Le blob de démonstration reste stocké côté serveurs OPAQUE-Store ; KACHIMA devra placer l'enveloppe de la clé de contenu dans la photo.

**Séparation du processus coordinateur — PR #48 :** la CI `48513239647` a réussi. Le processus client crée localement la requête OPAQUE aveuglée et conserve le PIN, le secret d'inscription et les clés d'exportation. Un processus Python lancé avec le mode `spawn` exécute TP-DKG, communique avec les trois processus serveurs et renvoie les réponses publiques ; le client termine localement l'inscription et calcule les clés d'exportation. Le PIN, le secret d'inscription et les clés d'exportation ne sont pas transmis au processus coordinateur. Cette étape sépare les rôles au niveau des processus, mais les quatre processus tournent sur le même runner CI : elle ne prouve ni séparation d'administration, ni isolation multi-hôte, ni déploiement d'un véritable coordinateur API KACHIMA. Le coordinateur de référence crée et distribue encore les parts zéro 3hashTDH ; ce mécanisme reste à spécifier et à valider. Le test n'est pas un audit indépendant de la confidentialité de tous les buffers et messages internes.

**Résultat complémentaire TP-DKG 3/2 :** le `make test` amont de `liboprf` exécute explicitement `(ulimit -s 66000; ./tp-dkg 3 2)`. Cette commande a réussi dans le job C de la CI KACHIMA `48507167270`. Le test utilise trois pairs et le coordinateur dans un seul processus, avec réseau simulé en mémoire ; il confirme le fonctionnement du protocole 3/2 dans le harnais, pas l'isolation réelle des trois serveurs.

**Résultat complémentaire du test STP-DKG 5/2 :** après échec avec la limite de pile par défaut (segfault, code 139), le même binaire amont termine avec succès lorsque la CI applique `ulimit -s 1966000`, comme dans le test amont 9/4. Le harnais affiche son marqueur final `ewige blumenkraft!!5!` sans cheater détecté. La correction est intégrée dans la CI ; la CI de validation PR `47628629695` et la CI post-fusion `47629016994` sont vertes. Ce résultat porte uniquement sur le harnais : coordonnateur STP et cinq pairs sont simulés dans un seul processus, avec réseau en mémoire. Le rôle de confiance du STP, les communications entre serveurs indépendants et les garanties de l'architecture distribuée restent à démontrer.

### 12.5. Limites de sécurité qui restent à résoudre

1. **Coordinateur DKG :** la PR #48 a déplacé l'état TP-DKG dans un processus coordinateur distinct du processus client ; le test utilise également trois processus serveurs locaux. Le processus client conserve le PIN, le secret d'inscription et les clés d'exportation. Cela ne constitue pas encore le coordinateur API KACHIMA ni trois domaines de confiance indépendants : tous les processus restent sur le même runner. Il faut construire le coordinateur KACHIMA réel, vérifier les identités et les canaux Noise_XK entre hôtes, auditer les données visibles par le coordinateur et résoudre la génération/distribution des parts zéro 3hashTDH. Documenter aussi le risque de disponibilité du TP-DKG non robuste.
2. **Faible entropie du PIN :** quatre chiffres ne représentent que 10 000 possibilités. Le PAKE et le seuil empêchent qu'une photo seule fournisse un vérificateur hors ligne ; toutefois, la compromission du nombre de parts suffisant, avec les enregistrements associés, peut rendre une attaque par dictionnaire hors ligne possible. Cette limite doit être intégrée au modèle de menace et aux exigences d'exploitation. Si l'attaquant possède à la fois la photo et le code communiqué séparément, les tentatives en ligne doivent être contenues par une limitation distribuée, atomique et résistante au contournement.
3. **Enveloppe locale KACHIMA :** démontrer que l'expéditeur et le destinataire obtiennent le même `export_key`, dérivent localement une clé d'enveloppement avec un contexte lié à la référence du message, et peuvent envelopper/désenvelopper une clé de contenu aléatoire dans la photo. Aucun blob de contenu ne doit être stocké sur le serveur.
4. **Persistance serveur :** spécifier le stockage protégé des enregistrements OPAQUE, des parts OPRF et des parts auxiliaires ; définir chiffrement au repos, séparation des clés, rotation, révocation, expiration et purge.
5. **Interopérabilité complète :** vérifier les six vecteurs réels et les trois vecteurs factices de RFC 9807, les bindings nécessaires au Web Reader et au mobile, et les fonctions de seuil avec tests négatifs.
6. **Anti-abus en ligne :** définir des quotas et blocages distribués, résistants aux changements de session et aux demandes concurrentes, sans exposer les compteurs dans les réponses.
7. **Audit et licence :** vérifier la maintenance, les licences de chaque composant et obtenir une revue de sécurité indépendante avant toute adoption.

### 12.6. Prochaine tâche concrète

Construire le banc d'intégration DKG/OPAQUE dans un laboratoire isolé en partant du TP-DKG de `liboprf`, qui accepte `n=3,t=2`. Ne pas utiliser STP-DKG 5/2 comme architecture cible : il ne satisfait pas la topologie 2-sur-3 approuvée.

1. **Premier découpage de processus réalisé par PR #48 :** le TP-DKG est exécuté dans un processus coordinateur séparé du processus client. Étape restante : remplacer ce helper de laboratoire par le véritable coordinateur KACHIMA, avec protocole d'API authentifié, contrôle d'accès, gestion de session et séparation d'exploitation des trois nœuds OPRF. Ne pas déduire du test local une séparation de domaines de confiance.
2. **Processus séparés exercés en laboratoire par PR #48 :** un coordinateur et trois serveurs OPAQUE-Store fonctionnent comme processus distincts sur le même runner CI. Il reste à exécuter ces rôles sous des identités et hôtes indépendants, à vérifier explicitement les clés d'identité Noise_XK, l'authentification, la confidentialité des messages pair-à-pair et l'absence de part privée en clair côté coordinateur. Tester aussi l'abandon, l'échec propre et le redémarrage complet de la cérémonie (TP-DKG est non robuste).
3. Raccorder la valeur scalaire de `TP_DKG_PeerState.share` (structure `TOPRF_Share`) au callback `keygen` de `opaque_CreateRegistrationResponse_core`. Ne pas confondre cette structure avec `STP_DKG_PeerState.share[]` et ses parts auxiliaires VSS.
4. **Partage zéro 3hashTDH — test algébrique/processus réalisé par PR #50 :** trois processus pairs génèrent chacun indépendamment un polynôme aléatoire de seuil 2 dont le terme constant est zéro ; chaque pair reçoit les évaluations qui lui sont destinées, les additionne localement et ne renvoie au processus parent qu'une évaluation de groupe partielle. La CI vérifie que les trois sous-ensembles 2-sur-3 interpolent vers l'élément neutre. Ce test n'est pas encore raccordé à `opaque_CreateRegistrationResponse_core` ni au protocole réseau des serveurs : le helper OPAQUE-Store `client.dkg` continue de générer centralement les parts zéro et de les envoyer aux serveurs. Il faut remplacer ce comportement par une distribution authentifiée et confidentielle entre pairs, puis valider les parts locales dans le serveur. Ne pas réutiliser une part VSS comme partage zéro.
5. Fournir un `ssid_S` identique pour les trois pairs et propre à chaque opération OPAQUE.
6. Valider l'inscription et l'authentification avec deux pairs, le refus sous le seuil, un PIN erroné, les demandes concurrentes et abandonnées, et l'absence de reconstruction de la clé OPRF complète côté client ou coordinateur.
7. Vérifier que l'enveloppe de la clé de contenu est produite et consommée localement, liée à la référence du message, et transportée dans la photo ; aucun blob de contenu ni clé de contenu ne doit être stocké sur le serveur.

Le laboratoire démontre maintenant les trois paires 2-sur-3, les trois refus 1-sur-3, le PIN erroné et la reprise, un processus coordinateur séparé du client, ainsi qu'un test fonctionnel de partage zéro additif généré par trois processus pairs (PR #50). Ce dernier test utilise des files IPC locales et ne prouve ni transport réseau authentifié/chiffré, ni intégration aux serveurs OPAQUE : le helper OPAQUE-Store conserve son partage zéro centralisé. Il reste à remplacer le coordinateur de test par le coordinateur KACHIMA, à établir trois domaines d'exploitation réellement indépendants, à raccorder le partage zéro local à 3hashTDH dans chaque serveur, et à tester l'enveloppe de clé de contenu transportée dans la photo. Les wrappers WebAssembly/Android, la persistance protégée, la rotation des parts, l'anti-abus et la revue indépendante restent des validations obligatoires.

Ne raccorder aucun de ces composants aux routes API V1 sensibles ni aux données utilisateur avant réussite de ces tests et révision coordonnée des DTO, schémas JSON, OpenAPI et tests.

Le STP-DKG épinglé refuse 2-sur-3 (`t >= 2`, `n >= 2*t+1`). Si KACHIMA impose trois nœuds avec un seuil 2-sur-3, évaluer un DKG différent, compatible avec cette exigence. Après validation du banc DKG/OPAQUE, réaliser le test d'enveloppe locale de la clé de contenu dans le paquet photo, puis définir la persistance protégée. Ne pas raccorder ces composants aux routes API ni aux données utilisateur avant validation de ces lots.


## 13. Audit source des interfaces DKG / OPAQUE — 10 décembre 2026

Cette section consigne une lecture des sources amont épinglées. Elle ne constitue ni une adoption de bibliothèque ni une validation cryptographique.

### 13.1. Rôle exact du STP dans STP-DKG

Dans la version épinglée de `liboprf`, le STP est explicitement décrit comme une partie semi-fiable qui orchestre le protocole et sert de relais/broadcast : les messages privés et de diffusion transitent par lui. Les pairs établissent des canaux protégés à partir de leurs clés de chiffrement à long terme ; les clés de signature des pairs sont connues des participants. Le STP conserve donc un rôle actif de coordination, de routage et de disponibilité. Il ne faut pas le décrire comme un simple relais neutre ou comme un composant entièrement non fiable.

Conséquences à démontrer avant adoption :
- possibilité pour le STP de retarder, supprimer, réordonner ou censurer des messages ;
- comportement si le STP est compromis, indisponible ou malveillant ;
- vérification des identités et des clés de pairs, du transcript et des messages de diffusion ;
- preuve que le STP ne peut pas apprendre les parts privées protégées par les canaux entre pairs ;
- indépendance réelle des domaines d'administration, des secrets, des sauvegardes et des opérateurs.

Sources : [stp-dkg.h au commit épinglé](https://github.com/stef/liboprf/blob/f925b87759d06ac97abc5b926fe0e7d0668a05ce/src/stp-dkg.h) ; [spécification STP-DKG au même commit](https://github.com/stef/liboprf/blob/f925b87759d06ac97abc5b926fe0e7d0668a05ce/docs/stp-dkg.txt).

### 13.2. Correspondance exacte avec l'interface OPAQUE C

Dans la version épinglée de `libopaque` :
- `opaque_CreateRegistrationResponse_core` reçoit un callback `toprf_keygencb` qui fournit un scalaire Ristretto de taille `crypto_core_ristretto255_SCALARBYTES` au contexte serveur ;
- le paramètre `zero` est une part distincte du partage de zéro attendu par 3hashTDH ;
- `ssid_S` doit être non nul lorsque le chemin 3hashTDH est utilisé ;
- lorsque `zero == NULL`, la fonction suit le chemin d'évaluation OPRF standard ; ce chemin ne doit pas être considéré comme équivalent au chemin 3hashTDH sans comparaison formelle de leurs propriétés ;
- `opaque_CombineRegistrationResponses` combine les réponses d'inscription au seuil.

La part DKG secrète `share[0]` est donc un candidat à fournir localement au callback `keygen`, mais cette correspondance de représentation, de groupe, de sérialisation, d'index et de durée de vie n'a pas encore été testée. La part `share[1]` du harnais STP-DKG est la part de masquage VSS ; elle ne remplace pas le partage aléatoire du secret zéro requis séparément par 3hashTDH.

**Mise à jour du 14 décembre 2026 :** un test d'adaptateur local (PR #57, `security-lab/libopaque/opaque_keygen_adapter.c`) couvre désormais la copie du scalaire de la part locale vers le callback `keygen` et la liaison d'index de la part zéro. Il ne lance ni TP-DKG ni transport pair-à-pair, et ne démontre pas la composition DKG + TOPRF + OPAQUE.

Sources : [opaque.h au commit épinglé](https://github.com/stef/libopaque/blob/6e9ac92f9a2289679e04b0b0c5fdc307bb3de54e/src/opaque.h) ; [opaque.c au même commit](https://github.com/stef/libopaque/blob/6e9ac92f9a2289679e04b0b0c5fdc307bb3de54e/src/opaque.c).

### 13.3. Deux pistes de laboratoire à comparer, sans arbitrage de production

**Piste A — STP-DKG + 3hashTDH**
- Le harnais amont impose `n >= 2*t+1` et refuse donc une configuration 2-sur-3.
- Le test 5-sur-2 actuellement vert est mono-processus et simule le coordonnateur ainsi que les cinq pairs.
- Il faut connecter la part DKG locale au callback `keygen`, concevoir séparément la génération et la distribution du partage de zéro, et établir le modèle de confiance du STP.
- Ce scénario ne valide pas une topologie de production.

**Piste B — DKG bytemare 2-sur-3 + évaluation TOPRF**
- Le laboratoire Go `security-lab/dkg` utilise `Ristretto255Sha512` et vérifie une cérémonie DKG 2-sur-3 ; son module dépend de `ecc v0.10.0`.
- Le laboratoire `security-lab/toprf` utilise `bytemare/voprf` et `ecc v0.9.0`. Les types Go ne sont pas interchangeables entre ces versions.
- La bibliothèque DKG expose une copie de la part scalaire encodée ; une passerelle par encodage canonique pourrait être testée, mais aucune compatibilité binaire ou cryptographique ne doit être supposée avant tests croisés de décodage, d'évaluation et de combinaison.
- Cette piste doit aussi être raccordée aux étapes exactes d'OPAQUE, et comparée au chemin 3hashTDH. Le fait qu'elle accepte 2-sur-3 ne suffit pas à démontrer qu'elle satisfait le même modèle de sécurité.

### 13.4. Tests discriminants avant tout choix

1. Générer les parts uniquement dans les participants du laboratoire ; aucun client ne joue le rôle de dealer pour la clé OPRF.
2. Vérifier les groupes, tailles et encodages canoniques des scalaires à chaque frontière Go/C.
3. Vérifier qu'une part locale alimente uniquement le callback du serveur correspondant et qu'aucune clé OPRF complète n'est reconstruite dans le client, le STP ou un coordinateur.
4. Tester l'inscription puis l'authentification avec le même seuil, le refus sous le seuil et les trois combinaisons de deux participants lorsque la topologie est 2-sur-3.
5. Tester séparément la génération/distribution du partage de zéro et l'association de son index à celui de la part DKG si 3hashTDH est retenu.
6. Tester participants absents, malveillants, messages rejoués, transcripts divergents, panne du STP, déni de service et rotation des parts.
7. Vérifier que les enregistrements OPAQUE, les parts et les journaux ne contiennent ni PIN brut, ni export_key, ni clé de contenu, ni part secrète en clair hors du stockage protégé prévu.
8. Comparer les garanties et hypothèses de chaque piste avec une revue cryptographique indépendante avant de choisir.

**Conclusion de l'audit :** les interfaces source montrent un point d'intégration plausible entre la part scalaire locale et le callback OPAQUE, mais elles ne démontrent pas à elles seules que la composition DKG + TOPRF + OPAQUE est sûre. Les deux pistes restent expérimentales. Aucune route, persistance de données de déverrouillage ou décision de production n'est autorisée par cet audit.

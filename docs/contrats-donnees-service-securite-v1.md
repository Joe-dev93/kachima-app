# Contrats de données du service de sécurité — V1

**Statut :** V1 validée comme base fonctionnelle ; les détails cryptographiques et opérationnels restent à spécifier.  
**Portée :** données échangées et conservées par l'API minimale, sans définir le protocole cryptographique ni le schéma SQL définitif.

> **Addendum sécurité — 6 décembre 2026 (prioritaire sur les descriptions historiques ci-dessous).** Le code brut à quatre chiffres ne doit jamais être transmis au service, même via HTTPS, ni stocké ou journalisé. Les passages ci-dessous qui décrivent `accessCode` comme donnée reçue par l'API, ou `accessCodeVerifier` comme donnée persistée, sont obsolètes et ne doivent pas guider l'implémentation. Le code est traité côté client dans le protocole PAKE retenu. La photo seule ne doit pas permettre de tester les 10 000 codes hors ligne. L'étude OPAQUE + OPRF à seuil est en cours ; aucun vérificateur ni matériel sensible ne doit être ajouté à PostgreSQL avant validation du protocole. Voir [Spécification de sécurité — accès et déverrouillage](protocole-acces-deverrouillage-v1.md).

## 1. Règles directrices

1. Le service ne reçoit jamais la photo, le paquet secret extrait de l'image ou le message en clair.
2. Le code à quatre chiffres peut être transmis au service uniquement par HTTPS, pour traitement en mémoire. Il ne doit être ni stocké en clair ni écrit dans les journaux.
3. Une référence de message est aléatoire, opaque et non devinable. Elle n'est pas, à elle seule, une autorisation.
4. Les vérifications d'accès et les transitions d'état sont effectuées côté serveur.
5. Les données persistées sont limitées à ce qui est nécessaire à la vérification, à l'autorisation, à l'expiration, à la révocation et à la prévention des abus.
6. Les formats cryptographiques, la remise du secret et les mécanismes exacts de vérification restent hors de cette V1 et devront être spécifiés séparément.

## 2. Données que le service reçoit

### A. À l'enregistrement d'un message

Le mobile transmettrait, sur une connexion HTTPS :

| Champ logique | Description | Statut |
|---|---|---|
| `accessCode` | Code à quatre chiffres choisi/généré pour l'expérience utilisateur. Traité en mémoire uniquement. | Nécessaire au contrôle ; transmission et traitement à sécuriser. |
| `protectedUnlockMaterial` | Donnée opaque permettant au service de préparer une autorisation ultérieure sans recevoir le contenu de l'image. | Concept validé à préciser ; format et protection cryptographiques non définis. |
| `expiresAt` | Date d'expiration demandée, si une politique de durée est retenue. | Facultatif ; règles métier encore à décider. |
| `clientRequestId` | Identifiant aléatoire de requête pour rendre l'enregistrement idempotent. | Proposition technique. |

Le serveur génère lui-même la référence opaque du message. Le mobile n'en choisit pas la valeur.

Le code est validé au format quatre chiffres ASCII. Le serveur calcule un vérificateur adapté avec un secret serveur et les paramètres nécessaires ; il ne conserve pas le code en clair. Le choix précis de la fonction, des paramètres et de la gestion des secrets dépendra de la spécification de sécurité.

### B. À une demande d'autorisation de lecture

Le lecteur Web transmettrait :

| Champ logique | Description |
|---|---|
| `messageReference` | Référence opaque extraite localement de l'image ou fournie par le lien. |
| `accessCode` | Code saisi par le destinataire, transmis via HTTPS et traité en mémoire. |
| `readRequestId` | Identifiant aléatoire de requête pour gérer les répétitions réseau et éviter le double traitement. |
| `challengeResponse` | Réponse au challenge supplémentaire, uniquement si le protocole futur l'exige. |

La photo, le paquet chiffré et le message déchiffré ne sont pas joints à cette requête.

### C. Pour une révocation

Une demande de révocation doit inclure :
- la référence du message ;
- une preuve d'autorité de révocation dédiée, aléatoire et distincte de la référence publique.

Cette preuve ne doit pas être le code à quatre chiffres. Son mode de création, sa remise à l'expéditeur et son stockage protégé restent à définir. Sans preuve d'autorité, la référence seule ne permet pas de révoquer un message.

## 3. Données conservées

### PostgreSQL — métadonnées durables minimales

| Champ logique | Finalité |
|---|---|
| `messageReference` | Identifiant opaque du message. |
| `status` | `active`, `consumed`, `expired` ou `revoked`. |
| `accessCodeVerifier` | Vérificateur non réversible utilisable par le service ; jamais le code brut. |
| `protectedUnlockMaterial` | Matériel opaque protégé nécessaire au futur mécanisme d'autorisation. |
| `createdAt` | Date d'enregistrement. |
| `expiresAt` | Date d'expiration, si définie. |
| `firstAuthorizedAt` | Date de la première autorisation, si elle a eu lieu. |
| `revokedAt` | Date de révocation, si elle a eu lieu. |
| `revocationCredentialVerifier` | Vérificateur de la preuve de révocation, si cette fonction est retenue. |

Ces noms sont des noms logiques, pas encore des colonnes SQL définitives. Le stockage de `protectedUnlockMaterial` ne sera accepté qu'après validation de son modèle de protection et de gestion des clés.

### Redis — données temporaires anti-abus

- compteurs de tentatives et fenêtres temporelles ;
- temporisations et blocages temporaires ;
- identifiants de requêtes déjà traitées pendant leur fenêtre de validité ;
- challenges et sessions d'autorisation à durée courte, si nécessaires.

Les durées de vie précises et les règles de purge sont à définir. Redis ne doit pas devenir un stockage durable de contenu.

## 4. Données interdites dans les journaux

Ne jamais journaliser :
- le code d'accès, même partiellement ;
- la preuve de révocation ou les secrets de session ;
- la photo ou le contenu chiffré extrait ;
- le message en clair ;
- le matériel de déchiffrement en clair ;
- les corps complets des requêtes contenant des secrets.

Les journaux techniques peuvent contenir un identifiant de corrélation non sensible, le nom de l'opération, le résultat général, la date et des informations d'exploitation minimisées. Les adresses IP et autres identifiants techniques nécessitent une politique de minimisation et de conservation spécifique.

## 5. Données retournées par le service

### Enregistrement réussi

Réponse logique proposée :
- `messageReference` : référence opaque créée par le serveur ;
- `status` : `active` ;
- `createdAt` ;
- `expiresAt`, uniquement si une expiration est fixée ;
- `revocationCredential` : preuve secrète à conserver par l'expéditeur, si le modèle de révocation retenu l'utilise.

La preuve de révocation ne doit être retournée qu'une fois, sur la connexion sécurisée, et ne doit pas être récupérable ensuite depuis la référence publique.

### Autorisation réussie

Réponse logique proposée :
- `authorizationGrant` : autorisation opaque, limitée dans le temps et liée à la demande ;
- `expiresAt` : date d'expiration de cette autorisation ;
- `accessState` : état d'accès utile au lecteur.

Le contenu exact de `authorizationGrant` et la manière dont il permet l'accès au matériel de déchiffrement ne sont pas définis dans cette V1. Il ne faut pas le remplacer par une clé en clair avant d'avoir spécifié et revu le protocole cryptographique.

### Échec

Le service retourne une réponse générique pour les cas où la référence n'existe pas, le code est incorrect, ou le message n'est plus accessible. Cela limite les possibilités d'énumération et de collecte d'informations.

Une limitation temporaire peut être signalée par une réponse dédiée de type « réessayer plus tard », sans exposer les compteurs internes ni les règles anti-abus.

## 6. Opérations API envisagées

Les routes ci-dessous sont des propositions de travail, pas encore une API implémentée :

| Opération | Rôle |
|---|---|
| `POST /v1/messages` | Enregistrer un message et obtenir sa référence. |
| `POST /v1/messages/{reference}/authorize` | Vérifier une demande de lecture et obtenir une autorisation temporaire. |
| `POST /v1/messages/{reference}/revoke` | Révoquer un message avec une preuve d'autorité. |

Aucune route publique de consultation détaillée des métadonnées n'est nécessaire au lecteur dans le périmètre actuel.

## 7. Contrôles obligatoires côté serveur

- validation stricte des formats et tailles des entrées ;
- HTTPS obligatoire ;
- limitation des tentatives par message et protections complémentaires contre l'automatisation ;
- comparaison du vérificateur sans fuite temporelle exploitable ;
- traitement atomique des demandes concurrentes et des transitions d'état ;
- refus d'autoriser un message expiré ou révoqué ;
- idempotence des opérations de création et d'autorisation en cas de répétition réseau ;
- expiration courte des autorisations ;
- protection des secrets au repos et séparation des secrets applicatifs ;
- réponses génériques qui ne permettent pas d'énumérer les références ;
- absence de données sensibles dans les journaux, erreurs et outils de suivi.

## 8. Points qui restent à décider avant implémentation

1. Le protocole cryptographique exact et la nature de `protectedUnlockMaterial`.
2. Ce que contient une `authorizationGrant` et comment elle autorise le déchiffrement local sans exposer le secret au serveur ou à des tiers non autorisés.
3. La génération, le stockage et la remise de la preuve de révocation.
4. La durée de validité des messages et des autorisations.
5. Les seuils de tentatives, les fenêtres, les blocages et les règles de déblocage.
6. Le protocole de nouvelle tentative avec chiffre supplémentaire.
7. Les règles de conservation et suppression des métadonnées et journaux.
8. Le comportement précis en cas d'interruption réseau et de demandes simultanées.

## 9. Principe de validation

Cette V1 définit les catégories de données et les responsabilités attendues. Elle ne constitue ni un schéma SQL final, ni une définition OpenAPI complète, ni une spécification cryptographique. Aucun code de production ne doit être écrit sur la base des champs sensibles encore non spécifiés.

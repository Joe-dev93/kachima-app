# Modèle de persistance KACHIMA — V1

**Statut :** modèle logique validé pour le périmètre non secret ; migration SQL versionnée, adaptateur `PostgresMessageRepository`, configuration du pool et runner de migrations implémentés. La CI valide l'application répétée des migrations ; l'adaptateur n'est pas encore injecté au démarrage de l'API.
**Périmètre :** séparation PostgreSQL / Redis, données durables, données temporaires et prérequis de sécurité.

## 1. Objectif

Définir ce que le service minimal doit conserver sans transformer KACHIMA en service de stockage de messages.

PostgreSQL conserve les métadonnées nécessaires au cycle de vie du message. Redis prend en charge les états temporaires liés aux tentatives, aux limites anti-abus et, si le protocole le confirme, aux autorisations à durée courte.

Le serveur ne stocke jamais :
- les photos ;
- le paquet secret embarqué dans l'image ;
- le message en clair ;
- le code d'accès à quatre chiffres en clair ;
- une clé de déchiffrement en clair.

## 2. Matrice de persistance

| Donnée | Destination envisagée | Décision |
|---|---|---|
| Référence opaque du message | PostgreSQL | Durable ; générée par le serveur et unique. |
| État du message | PostgreSQL | Durable ; valeurs du cycle de vie validé. |
| Date de création | PostgreSQL | Durable. |
| Date d'expiration | PostgreSQL | Durable, nullable tant que la politique d'expiration le permet. |
| Date de première autorisation | PostgreSQL | Durable ; indique l'autorisation, pas une lecture humaine confirmée. |
| Date de révocation | PostgreSQL | Durable, nullable. |
| Code à quatre chiffres | Mémoire du processus uniquement | Jamais stocké ni journalisé en clair. |
| Vérificateur du code | PostgreSQL, après spécification | Stockage bloqué jusqu'à définition de la fonction de dérivation, des paramètres, du secret serveur et de la rotation. |
| `protectedUnlockMaterial` | PostgreSQL chiffré/protégé, éventuellement autre stockage | Bloqué jusqu'à définition du format, du chiffrement au repos, de la gestion des clés et du cycle de suppression. |
| Preuve de révocation brute | Réponse unique au client, puis mémoire lors de la vérification | Jamais stockée en clair. |
| Vérificateur de révocation | PostgreSQL, après spécification | Hash/vérificateur uniquement ; bloqué jusqu'à définition du format et de la vérification. |
| `clientRequestId` et résultat de création | PostgreSQL ou Redis selon la durée retenue | Idempotence à spécifier : portée, rétention, comparaison sûre et réponse répétée. |
| `readRequestId` et résultat d'autorisation | Redis envisagé | Temporaire ; TTL et règles de rejeu à définir. |
| Compteurs et fenêtres de tentatives | Redis | Temporaires ; seuils, clés et politique d'expiration à définir. |
| Challenges et états de progression | Redis | Temporaires ; uniquement après spécification du protocole de challenge. |
| `authorizationGrant` | Redis envisagé | Temporaire ; stockage, usage unique, TTL et invalidation atomique à définir. |
| Photos, paquet secret, message clair | Nulle part côté serveur | Interdit dans le périmètre actuel. |

## 3. Modèle relationnel logique proposé

### Entité `messages`

Cette entité représente le cycle de vie général d'un message, pas les lectures individuelles.

| Attribut logique | Type logique | Nullabilité | Règle |
|---|---|---|---|
| `id` | UUID | Non | Clé primaire interne, non exposée comme référence publique. |
| `message_reference` | Identifiant opaque | Non | Unique ; généré par le serveur. |
| `status` | Enum contrôlé | Non | `active`, `consumed`, `expired`, `revoked`. |
| `created_at` | Timestamp avec fuseau | Non | Date UTC de création. |
| `expires_at` | Timestamp avec fuseau | Oui | Date limite si une expiration est fixée. |
| `first_authorized_at` | Timestamp avec fuseau | Oui | Renseigné une seule fois lors de la première autorisation accordée. |
| `revoked_at` | Timestamp avec fuseau | Oui | Renseigné lors d'une révocation effective. |

L'état `draft` existe dans le cycle fonctionnel, mais le contrat API actuel enregistre directement un message en `active`. Le stockage d'un brouillon serveur n'est donc pas inclus dans cette première proposition.

### Contraintes d'intégrité

- `message_reference` doit avoir une contrainte UNIQUE.
- Les dates doivent être cohérentes : `expires_at`, si présent, est postérieur à `created_at`.
- `first_authorized_at` est renseigné au plus une fois.
- `revoked_at` est renseigné uniquement lors de la transition vers `revoked`.
- Les transitions d'état suivent le cycle validé ; aucune transition depuis `consumed`, `expired` ou `revoked` vers `active`.
- Une autorisation doit vérifier l'état et l'expiration dans une opération transactionnelle/atomique.
- Les états d'accès ultérieurs ne doivent pas être déduits du seul statut `consumed`.

Ces contraintes sont logiques. Leur traduction SQL devra être vérifiée avec les règles exactes de transition et de concurrence.

## 4. Pourquoi ne pas créer tout de suite les colonnes sensibles ?

Le contrat API transporte des champs opaques, mais « opaque » ne signifie pas automatiquement « sûr à stocker ».

Avant de persister `protectedUnlockMaterial`, il faut déterminer :
1. si le serveur doit pouvoir le relire ;
2. qui détient les clés de protection ;
3. si le chiffrement est effectué côté client ou côté serveur ;
4. comment les clés sont renouvelées et révoquées ;
5. comment le matériel est supprimé à expiration ou révocation.

Avant de persister un vérificateur du code à quatre chiffres, il faut définir un mécanisme qui tienne compte de son faible espace de recherche (10 000 combinaisons). Un hash rapide classique ne suffit pas à protéger efficacement ce code contre une attaque hors ligne. La protection doit inclure un secret serveur conservé séparément, des paramètres de dérivation adaptés et des contrôles d'essais en ligne.

Le vérificateur de révocation doit lui aussi être conçu avant stockage. La preuve brute ne doit jamais être conservée.

## 5. Rôle de Redis

Redis est destiné aux données temporaires et aux opérations nécessitant une expiration rapide :

- compteurs de tentatives et fenêtres anti-abus ;
- blocages temporaires ;
- challenges et progression du mécanisme supplémentaire, après spécification ;
- clés d'idempotence de courte durée, si ce choix est retenu ;
- autorisations temporaires, si leur protocole le confirme.

Chaque clé devra avoir un TTL explicite. Les noms de clés ne doivent pas contenir de secrets. Les valeurs ne doivent pas contenir de données permettant de reconstruire le message ou sa clé de déchiffrement.

Redis ne remplace pas PostgreSQL pour l'état durable du message.

## 6. Cohérence PostgreSQL / Redis

Une révocation doit empêcher toute nouvelle utilisation d'une autorisation non encore consommée. Comme PostgreSQL et Redis ne partagent pas une transaction ACID, il faudra choisir un mécanisme explicite, par exemple :

- état durable de révocation dans PostgreSQL comme source de vérité ;
- vérification de cet état au moment de consommer un grant ;
- invalidation Redis lors de la révocation ;
- comportement fermé (refus d'accès) si l'état de révocation ne peut pas être vérifié.

Le mécanisme exact dépendra du protocole de grant. Il ne faut pas supposer qu'une simple suppression Redis suffit à garantir la révocation.

## 7. Périmètre de la première migration autorisable

**Migration créée :** `apps/api/migrations/0001_create_messages.sql`.

Elle est limitée à la table `messages` et aux seules métadonnées non secrètes : identifiant UUID interne, référence opaque, état, dates de création/expiration/première autorisation/révocation. Les contraintes SQL couvrent l'unicité et la non-vacuité de la référence, les états autorisés, la cohérence des dates et la cohérence entre état et horodatages. Les tests d'intégrité sont dans `apps/api/migrations/tests/0001_create_messages.test.sql` et sont exécutés sur un vrai service PostgreSQL dans la CI.

Cette migration et l'adaptateur `apps/api/src/messages/postgres-message-repository.ts` couvrent uniquement les métadonnées et le cycle de vie. Le pilote `pg` est déclaré dans `apps/api/package.json`. Les opérations d'enregistrement, d'autorisation et de révocation restent conditionnées à la validation externe des preuves ; les vérificateurs, le matériel protégé, l'idempotence et les grants ne sont pas inclus. L'adaptateur PostgreSQL n'est pas encore branché au serveur.

Il est préférable d'assumer explicitement cette limite plutôt que de stocker prématurément des secrets avec une protection improvisée.

## 8. Décisions restant à prendre avant le stockage complet

1. Format et protection de `protectedUnlockMaterial`.
2. Fonction de vérification du code à quatre chiffres, secret serveur, paramètres et rotation.
3. Génération et vérification de la preuve de révocation.
4. Durée de validité par défaut et règles d'expiration.
5. Durées de vie et sémantique des clés d'idempotence.
6. Durée de vie, usage et invalidation des autorisations.
7. Seuils et durées des limitations d'essais.
8. Politique de purge PostgreSQL et Redis.
9. Gestion atomique des demandes concurrentes et de la révocation.

## 9. Séquence de réalisation

1. Valider ce modèle logique et sa séparation des responsabilités.
2. Définir les contrats de repository de l'API, sans y faire transiter de secrets non spécifiés.
3. **Réalisé :** migration SQL versionnée et tests d'intégrité des métadonnées ; exécution PostgreSQL dans la CI.
4. **Réalisé et testé en CI :** pilote `pg`, adaptateur `PostgresMessageRepository`, transitions atomiques par `UPDATE` conditionnel et tests d'intégration PostgreSQL sous concurrence.
5. **Réalisé en code :** configuration stricte du pool (`DATABASE_URL`, paramètres bornés, TLS vérifié en production), callback obligatoire pour les erreurs de clients inactifs, et runner de migrations sérialisé par verrou consultatif avec transactions et empreintes SHA-256. La CI vérifie l'idempotence en lançant le runner deux fois.
6. Intégrer le pool à la composition applicative lorsque les services métier seront prêts ; garantir `pool.end()` à l'arrêt.
7. Définir séparément les protocoles de vérification, de révocation et de grant avant d'ajouter leurs données.
8. Ajouter Redis et ses TTL lorsque les règles anti-abus et d'autorisation seront arrêtées.

**Règle de sécurité :** aucune implémentation ne doit considérer qu'une donnée est sûre à persister simplement parce que son champ API est typé comme une chaîne opaque.

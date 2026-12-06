# Inventaire des ports applicatifs KACHIMA — V1

**Statut :** audit des dépendances réalisé ; aucun protocole de sécurité ni contrat cryptographique ajouté.
**Base vérifiée :** `main`, HEAD `0ce726917c4ef3a32425798a2ac0661cd4de281f`.

## 1. Objectif

Préparer l'implémentation future de `MessageApiServices` en distinguant :
- les dépendances métier déjà disponibles ;
- les dépendances neutres qui peuvent être abstraites sans décision de sécurité ;
- les dépendances dont le contrat dépend encore du protocole d'accès, de déverrouillage ou de révocation.

Ce document ne modifie ni les DTO, ni les routes, ni OpenAPI.

## 2. Inventaire par opération

| Opération | Dépendance | État | Décision |
|---|---|---|---|
| Création | `MessageRepository` | Interface et adaptateurs mémoire/PostgreSQL réalisés | Réutiliser ; il ne reçoit que les métadonnées autorisées |
| Création | Horloge serveur | Injection `() => Date` déjà présente dans `MessageLifecycleService` | Port fonctionnel déjà satisfait ; ne pas créer une abstraction redondante |
| Création | Génération de référence | Non définie | Reporter le contrat jusqu'à l'arbitrage du format, de l'imprévisibilité et de l'unicité de la référence |
| Création | Idempotence `clientRequestId` | Règle fonctionnelle décrite, mécanisme sûr non défini | Reporter le port de stockage/comparaison ; ne pas comparer naïvement des entrées contenant des champs sensibles |
| Création | Traitement de `accessCode` et `protectedUnlockMaterial` | Protocole non défini | Aucun port de vérification ou de protection à figer maintenant |
| Création | Preuve de révocation retournée | Protocole non défini | Reporter génération, remise et conservation éventuelle |
| Autorisation | `MessageRepository` | Réalisé | Réutiliser uniquement après preuve valide |
| Autorisation | Horloge serveur | Injection fonctionnelle existante | Réutiliser |
| Autorisation | Vérification de la preuve d'accès | Non définie | Port bloqué par le protocole ; aucun vérificateur factice |
| Autorisation | Idempotence `readRequestId` | Fenêtre et comportement à préciser | Reporter le port |
| Autorisation | Limitation anti-abus | Politique et stockage temporaire non définis | Reporter le port Redis/rate limiter |
| Autorisation | Émission, stockage et invalidation du grant | Sémantique et protocole non définis | Reporter ; ne pas émettre de grant simulé |
| Révocation | `MessageRepository` | Réalisé | Réutiliser uniquement après preuve valide |
| Révocation | Horloge serveur | Injection fonctionnelle existante | Réutiliser |
| Révocation | Vérification de la preuve de révocation | Non définie | Port bloqué par le protocole ; aucun vérificateur factice |
| Révocation | Invalidation des grants | Dépend du protocole de grant | Reporter |

## 3. Ports déjà disponibles

### Persistance du cycle de vie

`MessageRepository` est déjà le port métier durable. Il expose la création, la recherche et les transitions atomiques des métadonnées. Les secrets, codes, vérificateurs, grants et preuves brutes sont explicitement exclus de son modèle.

### Temps

`MessageLifecycleService` reçoit déjà une fonction `() => Date` injectable. Cette fonction est le port minimal d'horloge : elle rend les tests déterministes et empêche le client de choisir l'heure des transitions. Une interface objet `Clock` n'apporterait actuellement aucune capacité supplémentaire ; elle n'est donc pas ajoutée.

## 4. Dépendances volontairement non définies

Il serait prématuré de créer maintenant des interfaces TypeScript pour :
- la vérification du code à quatre chiffres ;
- le traitement de `protectedUnlockMaterial` ;
- la génération et la vérification des preuves de révocation ;
- la génération et la consommation de `authorizationGrant` ;
- l'idempotence lorsque la comparaison sûre des demandes n'est pas spécifiée ;
- les limitations d'essais lorsque les fenêtres, seuils et règles de déblocage ne sont pas arrêtés.

Le nom d'une interface ne rend pas son contrat neutre : ses entrées, sorties, garanties et règles de conservation pourraient imposer un protocole non validé. Ces ports seront définis à partir d'une spécification approuvée, pas avant.

## 5. Écarts documentaires/contractuels à conserver visibles

1. Le document `docs/api-contrats-v1.md` indique que le code à quatre chiffres est transmis uniquement lors de l'autorisation, mais `CreateMessageRequest` et le schéma Fastify exigent aussi `accessCode` à la création.
2. Le contrat expose `protectedUnlockMaterial`, mais le repository PostgreSQL actuel ne stocke volontairement aucun matériel de déverrouillage.
3. La règle de sécurité actuellement retenue interdit de transmettre le code brut à l'API. Les DTO et schémas existants ne sont pas modifiés unilatéralement.

Ces écarts empêchent de construire un service de création complet et sûr tant que le protocole et la cohérence du contrat ne sont pas arbitrés.

## 6. Conclusion et prochaine étape

L'inventaire ne révèle qu'un port neutre supplémentaire potentiel : l'horloge. Il est déjà correctement injecté sous forme de fonction. Ajouter une interface `Clock` distincte serait une abstraction sans bénéfice immédiat.

Les autres dépendances applicatives sont soit déjà couvertes par `MessageRepository`, soit liées à des décisions de sécurité et d'idempotence encore ouvertes. **Aucun nouveau port TypeScript ni service incomplet n'est donc ajouté dans ce lot.**

La prochaine étape technique utile, sans rouvrir le protocole, est de préparer la composition applicative autour du repository et de l'horloge uniquement lorsque les contrats d'entrée/sortie peuvent être définis sans accepter ni traiter des secrets non spécifiés. Le branchement de `MessageApiServices` reste bloqué jusque-là ; le serveur ne doit pas démarrer avec des services partiels.

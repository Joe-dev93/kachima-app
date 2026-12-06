# Contrats API KACHIMA — V1

**Statut :** V1 validée fonctionnellement par l'utilisateur ; les choix cryptographiques et les schémas détaillés restent ouverts.  
**Base technique :** API Node.js/Fastify, contrats JSON sur HTTPS.  
**Périmètre :** enregistrement, autorisation de lecture et révocation. Le protocole cryptographique reste séparé.

> **Addendum sécurité — 6 décembre 2026 (prioritaire sur les exemples historiques ci-dessous).** Le code brut à quatre chiffres ne doit être envoyé ni à la création ni à l'autorisation. Les champs `accessCode` présents dans les exemples et DTO V1 sont des placeholders historiques incompatibles avec l'exigence actuelle ; ils ne constituent pas un contrat autorisé pour le futur lecteur. Les routes métier ne doivent pas être activées tant que le protocole d'accès n'a pas été validé et que les DTO, schémas, OpenAPI et tests n'ont pas été révisés ensemble. Le client doit prouver la connaissance du code par un protocole cryptographique sans le révéler. Voir [Spécification de sécurité — accès et déverrouillage](protocole-acces-deverrouillage-v1.md). Aucun second secret long ne doit être ajouté au parcours utilisateur.

## 1. Principes communs

- Préfixe de version : `/v1`.
- Format des échanges : JSON UTF-8.
- Transport : HTTPS obligatoire hors environnement local de développement.
- Les corps de requête et réponses ne doivent jamais contenir la photo, le paquet secret embarqué ou le message en clair.
- Le code à quatre chiffres est transmis uniquement dans la requête d'autorisation, traité en mémoire et exclu des journaux.
- Les champs désignant des secrets ou matériels cryptographiques restent opaques à l'API. Leur format et leur protection doivent être définis dans une spécification de sécurité distincte.
- Les identifiants de requête sont générés aléatoirement par le client et ne sont jamais considérés comme des preuves d'autorisation.

## 2. Enregistrement d'un message

### Requête

`POST /v1/messages`

Exemple de structure logique :

```json
{
  "clientRequestId": "identifiant-aleatoire",
  "accessCode": "4821",
  "protectedUnlockMaterial": "donnee-opaque-protegee",
  "expiresAt": null
}
```

Règles :
- `clientRequestId` est obligatoire et sert à rendre la création idempotente.
- `accessCode` doit contenir exactement quatre chiffres ASCII. Il n'est jamais conservé en clair.
- `protectedUnlockMaterial` est une donnée opaque dont le format, la taille maximale et le mécanisme de protection restent à spécifier.
- `expiresAt` est facultatif tant que la politique d'expiration n'est pas arrêtée. Le serveur doit refuser une date invalide ou passée.

### Réponse de succès — `201 Created`

```json
{
  "messageReference": "reference-opaque-aleatoire",
  "status": "active",
  "createdAt": "2026-12-05T12:00:00Z",
  "expiresAt": null,
  "revocationCredential": "secret-unique-a-conserver"
}
```

La preuve de révocation n'est retournée que si le modèle retenu l'utilise. Elle est affichée/remise une seule fois à l'expéditeur et ne peut pas être récupérée ultérieurement à partir de la référence publique.

### Idempotence

Une répétition avec le même `clientRequestId` et le même contenu logique doit retourner le résultat initial sans créer un second message. La réutilisation de cet identifiant avec un contenu différent doit être rejetée. Le serveur ne doit pas conserver le code brut pour comparer les requêtes ; la stratégie d'idempotence doit donc s'appuyer sur un mécanisme sûr, à préciser lors de l'implémentation.

## 3. Autorisation d'une lecture

### Requête

`POST /v1/messages/{messageReference}/authorize`

```json
{
  "readRequestId": "identifiant-aleatoire",
  "accessCode": "4821",
  "challengeResponse": null
}
```

Règles :
- `messageReference` identifie le message mais ne donne aucun droit d'accès.
- `readRequestId` rend la demande idempotente pendant une fenêtre limitée.
- `accessCode` est traité en mémoire et jamais journalisé.
- `challengeResponse` est réservé au mécanisme de chiffre supplémentaire, qui n'est pas encore spécifié. Il ne doit pas être interprété avant définition du protocole.

### Réponse de succès — `200 OK`

```json
{
  "authorizationGrant": "jeton-opaque-temporaire",
  "grantExpiresAt": "2026-12-05T12:02:00Z",
  "accessState": "first_authorization"
}
```

Valeurs envisagées de `accessState` :
- `first_authorization` : première autorisation accordée ; le statut du message passe de `active` à `consumed`.
- `subsequent_authorization` : autorisation ultérieure accordée selon le futur protocole de nouvelle tentative.

Le jeton est temporaire, lié au message et à la demande, à usage limité. Son format, sa portée et son rôle exact dans la remise du matériel de déchiffrement restent à définir. Cette réponse ne doit pas contenir une clé de déchiffrement en clair dans la V1.

### Échec

Pour une référence inconnue, un code incorrect, un message expiré ou révoqué, le lecteur reçoit une réponse générique ne révélant pas lequel de ces cas s'est produit.

Une limitation temporaire peut être renvoyée distinctement, sans révéler les compteurs ou seuils internes.

## 4. Révocation

### Requête

`POST /v1/messages/{messageReference}/revoke`

```json
{
  "revocationCredential": "secret-de-revocation"
}
```

Règles :
- La référence seule ne suffit jamais à révoquer.
- La preuve de révocation est vérifiée côté serveur et n'est jamais journalisée.
- Une révocation réussie fait passer le message à `revoked`.
- Les autorisations non encore utilisées doivent être invalidées, selon le mécanisme de grant retenu.

### Réponse de succès — `200 OK`

```json
{
  "messageReference": "reference-opaque-aleatoire",
  "status": "revoked",
  "revokedAt": "2026-12-05T12:00:00Z"
}
```

Une révocation déjà effectuée peut être traitée comme un succès idempotent. Les messages expirés ou déjà révoqués ne redeviennent jamais actifs.

## 5. Format général des erreurs

Structure logique commune :

```json
{
  "error": {
    "code": "GENERIC_ACCESS_DENIED",
    "message": "Accès impossible.",
    "requestId": "identifiant-de-correlation"
  }
}
```

Codes HTTP envisagés :
- `400` : format de requête invalide ;
- `401` : preuve d'autorité absente ou invalide pour une opération protégée ;
- `404` : route inexistante ; ne pas utiliser pour révéler l'existence d'un message lors d'un échec d'autorisation ;
- `409` : conflit d'idempotence ou transition incompatible ;
- `413` : corps trop volumineux ;
- `415` : type de contenu non pris en charge ;
- `429` : limitation temporaire des demandes ;
- `500` : erreur interne générique.

Les erreurs d'autorisation de lecture doivent rester indistinguables pour les causes sensibles (référence inconnue, code erroné, expiration ou révocation). Les réponses ne doivent pas exposer de détails internes, de secrets ou de traces d'exécution.

## 6. Contrôles transversaux obligatoires

- Validation stricte des schémas, types, tailles et formats.
- Limites de taille du corps HTTP adaptées aux seules métadonnées attendues.
- Limitation des tentatives par message et protections anti-automatisation complémentaires.
- Traitement atomique des changements d'état et des demandes concurrentes.
- Idempotence contrôlée pour les opérations pouvant être répétées après une interruption réseau.
- Expiration courte des autorisations et invalidation après révocation.
- Aucun secret dans les journaux, traces, outils d'observabilité ou messages d'erreur.
- En-têtes de sécurité adaptés ; politique CORS restrictive pour le lecteur Web.
- Contrôles d'origine et protections contre les abus à définir sans considérer CORS comme un mécanisme d'authentification.

## 7. Points non figés

Cette proposition ne définit pas encore :
1. le format et la taille de `protectedUnlockMaterial` ;
2. le protocole de vérification du code et la protection du vérificateur ;
3. le format, la portée et l'utilisation de `authorizationGrant` ;
4. le mécanisme de remise effective du secret permettant le déchiffrement local ;
5. la preuve de révocation et sa remise sécurisée à l'expéditeur ;
6. le challenge de chiffre supplémentaire et les accès ultérieurs ;
7. les durées, seuils et fenêtres anti-abus ;
8. les règles finales de rétention, purge et suppression ;
9. les schémas OpenAPI/JSON Schema complets et les tests de contrat.

## 8. Critère avant développement

Les trois opérations décrites ici doivent être relues et validées fonctionnellement. Ensuite seulement, les schémas de requête/réponse pourront être figés dans OpenAPI et testés. Les champs cryptographiques resteront bloqués tant que leur protocole n'aura pas été spécifié et revu.

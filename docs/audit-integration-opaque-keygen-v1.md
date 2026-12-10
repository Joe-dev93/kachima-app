# Audit d'intégration OPAQUE / TP-DKG — callback keygen et authentification

**Statut :** audit de code source épinglé, non normatif. Aucun changement cryptographique ni activation de route.
**Base amont :**
- `stef/libopaque` : `6e9ac92f9a2289679e04b0b0c5fdc307bb3de54e`
- `stef/liboprf` : `f925b87759d06ac97abc5b926fe0e7d0668a05ce`
- Cible KACHIMA : TP-DKG à trois participants, seuil deux (2-sur-3), décision utilisateur du 10 décembre 2026.

## 1. Résultat déterminant : le callback `keygen` n'est pas appelé à chaque authentification

Dans `src/opaque.c`, `opaque_CreateRegistrationResponse_core` :

1. valide le point aveuglé ;
2. appelle `keygen(keygen_ctx, sec->kU)` lorsque le callback n'est pas nul ;
3. le callback écrit uniquement le scalaire dans `sec->kU` ;
4. si `zero` est fourni, la fonction exige un `ssid_S` non nul et appelle `toprf_3hashtdh` avec la part TOPRF, la part zéro, le point aveuglé et le `ssid_S` commun ;
5. la réponse publique et le contexte serveur sont ensuite produits.

Le type exact amont est :

```c
typedef int (*toprf_keygencb)(
    void *ctx,
    uint8_t k[crypto_core_ristretto255_SCALARBYTES]
);
```

Le callback reçoit donc un buffer scalaire de 32 octets Ristretto255, pas une structure `TOPRF_Share` complète.

Dans `src/toprf.h`, cette structure est :

```c
typedef struct {
    uint8_t index;
    uint8_t value[crypto_core_ristretto255_SCALARBYTES];
} __attribute__((packed)) TOPRF_Share;
```

**Conséquence d'intégration :** le callback local doit copier uniquement `share.value` vers le buffer de sortie, après avoir validé que la part appartient bien au pair local et que son index correspond à l'identité de participant attendue. Il ne doit jamais copier les 33 octets de la structure dans le buffer scalaire de 32 octets. L'index doit rester géré par la couche d'orchestration et les données de session ; il n'est pas transmis au callback.

## 2. Authentification : la clé locale provient du record, pas du callback

Dans `opaque_CreateCredentialResponse_core`, le chemin d'authentification :

- lit la part OPRF locale depuis `rec->kU`, le record serveur fourni à la fonction ;
- si `zero == NULL`, utilise l'évaluation OPRF standard ;
- si `zero != NULL`, exige `ssid_S` et appelle `toprf_3hashtdh` ;
- construit le buffer local `k` en plaçant l'index `zero[0]` en tête, puis en copiant le scalaire de `rec->kU` dans le reste du buffer.

Le callback `keygen` n'est donc pas le mécanisme de rechargement de la part TOPRF à chaque authentification. La part locale créée à l'inscription doit être conservée dans le record serveur correspondant, puis relue comme `rec->kU). La part zéro locale reste une entrée distincte fournie à chaque opération 3hashTDH, avec le même `ssid_S` pour les pairs participants.

## 3. Contrôles indispensables avant un banc d'intégration C

1. **Liaison d'identité :** associer chaque record à l'identité stable du serveur et à son index DKG d'origine ; ne jamais déduire l'index de l'ordre d'une liste de sous-ensemble.
2. **Callback d'inscription :** test C qui fournit à chaque processus serveur sa propre `TOPRF_Share`, vérifie que le callback ne renvoie que `.value`, et confirme qu'aucune part d'un autre pair n'est accessible au callback.
3. **Record local :** vérifier que le `rec->kU` persistant est exactement le scalaire local issu du DKG, et qu'aucun serveur ne reçoit les parts des autres.
4. **Authentification :** charger le record local, fournir la part zéro locale et le `ssid_S` commun, puis comparer les résultats pour les trois paires 2-sur-3.
5. **Cohérence des index :** vérifier explicitement que l'index de la part zéro utilisée par 3hashTDH correspond à l'identité du pair et à l'index du partage TOPRF ; rejeter toute discordance.
6. **Erreurs et mémoire :** tester callback absent/en échec, index inconnu, buffer invalide, `zero` absent, `ssid_S` vide, abandon et nettoyage/effacement des buffers sensibles.
7. **Non-régression :** maintenir les tests OPAQUE standards et les vecteurs RFC 9807 ; le succès des seuls tests de seuil ne prouve pas la conformité complète à la RFC.

## 4. Ce que les tests actuels ne prouvent pas

La PR #52 vérifie l'algèbre 3hashTDH avec des parts TOPRF de test et trois processus locaux : les trois sous-ensembles 2-sur-3 correspondent à l'OPRF de référence. Elle ne raccorde pas encore les parts du véritable TP-DKG au callback C, ne teste pas le chargement du record serveur par `opaque_CreateCredentialResponse_core`, et ne démontre pas un transport pair-à-pair réseau authentifié/chiffré.

Le helper OPAQUE-Store de référence conserve par ailleurs un modèle de distribution centralisé des parts zéro. Il doit être remplacé par une distribution pair-à-pair authentifiée et confidentielle avant de considérer cette voie pour la production.

## 5. Étape suivante

Construire un banc C isolé autour des deux fonctions réelles :

- inscription : `opaque_CreateRegistrationResponse_core` avec callback local alimenté par la part TP-DKG locale et la part zéro locale ;
- authentification : `opaque_CreateCredentialResponse_core` avec le record serveur contenant la part TOPRF locale, la part zéro locale et le `ssid_S` commun.

Le test doit couvrir les trois pairs et les trois combinaisons 2-sur-3, tout en vérifiant que le coordinateur ne reçoit aucune part scalaire privée. Si les interfaces amont ne permettent pas cette séparation sans modification non auditée, documenter précisément le blocage plutôt que de contourner l'API.

**Aucune route API sensible, aucun DTO, schéma SQL ou contrat OpenAPI ne doit être modifié dans ce lot. Aucune donnée utilisateur ne doit être utilisée.**

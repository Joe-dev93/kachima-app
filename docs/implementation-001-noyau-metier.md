# Étape 001 — Premier noyau métier

**Statut :** première implémentation du socle partagé.

## Livré

- TypeScript ajouté comme outil de développement du monorepo.
- Configuration TypeScript stricte du package `@kachima/core`.
- Contrats de base du message et vocabulaire des états.
- Validation de la limite de 500 points de code Unicode, sans modification ni normalisation du texte.
- Validation de forme du code à quatre chiffres ASCII.

## Hors périmètre volontaire

Cette étape ne réalise ni chiffrement, ni stéganographie, ni vérification serveur, ni autorisation de lecture. Elle ne définit pas non plus les transitions définitives des états. Ces éléments dépendent de la spécification de sécurité et des contrats de données à venir.

## Vérification locale

Depuis la racine du dépôt :

```powershell
npm install
npm run typecheck --workspace=@kachima/core
```

Le résultat attendu est une vérification TypeScript sans erreur. Les tests automatisés du comportement seront ajoutés dans une étape dédiée.

# Cahier des charges — module de dissimulation (stéganographie) KACHIMA

Statut : proposition non normative, 16 décembre 2026. Ne choisit aucune méthode ni aucune bibliothèque. Aucun code, DTO, schéma ni route n'est modifié (verrou ADR-003). Complète `docs/liaison-paquet-photo-reference-v1.md` (section 6) et `docs/decisions/ADR-005-decisions-protocole-acces.md`.

## 1. Objet

Définir ce que toute méthode de dissimulation (bibliothèque existante ou code propre) devra démontrer avant d'être intégrée à l'application. La méthode est un module remplaçable : le reste du système ne dépend que de l'interface décrite ci-dessous.

## 2. Décisions déjà prises

- La stéganographie est conservée : la photo porte le message chiffré.
- Limite provisoire du message : 140 octets UTF-8 (PR #68), soit une charge utile de l'ordre de 250 octets enveloppe cryptographique comprise.
- La stéganographie est un mécanisme de transport, jamais de confidentialité : le contenu est chiffré avant insertion.

## 3. Interface attendue

| Opération | Entrée | Sortie |
|---|---|---|
| Capacité | photo | nombre d'octets de charge utile robuste, ou refus si la photo est inadaptée (trop petite, trop uniforme, format non supporté) |
| Insérer | photo, charge utile (octets) | photo JPEG contenant la charge utile |
| Extraire | image reçue | charge utile, ou échec explicite |

L'extraction doit distinguer trois résultats : charge utile intègre, charge utile altérée (échec détecté), aucune charge utile. Elle ne doit jamais renvoyer une charge utile corrompue comme valide : un contrôle d'intégrité couvre la charge utile (le contrôle d'authenticité du contenu reste celui du chiffrement).

## 4. Critères d'acceptation

Chaque critère est mesuré sur un jeu d'au moins 30 photos réelles variées (portraits, paysages, captures, photos sombres, photos très texturées ou très uniformes), avec une charge utile de 250 octets.

| # | Scénario | Seuil |
|---|---|---|
| 1 | Fichier original non transformé | 100 % d'extraction |
| 2 | Recompression JPEG, qualités 95 à 60 | au moins 99 % |
| 3 | Équivalent WhatsApp (qualité d'environ 62, réduction à 1600 px sur le grand côté) | au moins 95 % |
| 4 | Double recompression (deux passages successifs) | au moins 95 % |
| 5 | Conversion d'un fichier PNG ou WebP en JPEG | au moins 95 % |
| 6 | Recadrage, rotation, capture d'écran | l'échec doit être détecté (aucune fausse réussite) ; la survie n'est pas exigée |
| 7 | Image modifiée au hasard (bruit, découpe) | 0 charge utile corrompue acceptée comme valide |

Les seuils sont des propositions à valider par le propriétaire. Les scénarios 2 à 5 sont d'abord simulés, puis confirmés sur messageries réelles (Telegram, WhatsApp, au minimum) lors de la prochaine APK ; les envois « en tant que document » sont mesurés à part.

## 5. Exigences de sécurité et de qualité

- La charge utile est indiscernable de l'aléatoire (chiffrée avant insertion) ; la méthode ne doit pas dépendre d'un secret d'insertion pour la confidentialité.
- Aucune charge utile, clé ni journal contenant du clair ne doit être écrit hors de l'appareil.
- Dégradation visuelle limitée : mesure de qualité (PSNR au moins 38 dB sur les photos de test) et revue visuelle.
- Exécution sur un téléphone Android milieu de gamme en quelques secondes pour une photo de 12 mégapixels.
- Licence compatible avec la distribution prévue ; une licence GPL-3.0 impose la publication du code source aux destinataires de l'APK et exige une décision explicite du propriétaire.
- Limites déclarées à l'utilisateur : le produit ne prétend pas que toute plateforme conserve le message.

## 6. Méthodes candidates (aucune adoptée)

| Candidat | Licence | État |
|---|---|---|
| Phasm (`phasm-core`, Rust) | GPL-3.0-only | modes Armor et Fortress annoncés robustes ; annonces de l'auteur non vérifiées ; non compilé ni testé ici |
| Code propre (DCT-QIM) | à définir | prototype jetable de simulation uniquement, non sûr, ne gère pas le recadrage |
| Bibliothèques de filigrane (`blind-watermark`, etc.) | MIT (blind-watermark) | filigranes, capacité non chiffrée, robustesse JPEG non documentée |

## 7. Livrables avant intégration

1. Jeu de photos de test et banc de simulation reproductible (hors dépôt ou sous `security-lab`).
2. Résultats par critère pour chaque candidat testé.
3. Décision du propriétaire sur la méthode et sa licence, consignée dans un ADR.
4. Seulement ensuite : intégration dans `packages/steganography` et dans l'application, sans toucher aux contrats d'API avant validation du protocole.

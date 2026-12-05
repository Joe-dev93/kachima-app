# @kachima/core

Premier noyau métier partagé de KACHIMA.

## Contenu initial

- constantes fonctionnelles : limite de 500 points de code Unicode, durée d'affichage du code (5 s) et du message (15 s) ;
- contrats TypeScript pour le message et ses états ;
- validation du texte et du format d'un code à quatre chiffres.

## Limites importantes

- La validation du code vérifie uniquement sa forme. Elle ne vérifie pas le code et n'autorise aucun déverrouillage.
- Le code à quatre chiffres n'est jamais une clé de chiffrement.
- Les états listés constituent le vocabulaire métier ; les transitions autorisées restent à spécifier.
- Aucun format cryptographique, format de paquet stéganographique ou contrat API n'est défini ici.

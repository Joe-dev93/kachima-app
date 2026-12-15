# ADR-005 - Décisions de modèle de confiance du protocole d'accès

Statut : décisions du propriétaire du dépôt, 15 décembre 2026. Elles ne lèvent pas le verrou d'ADR-003 : aucun code de sécurité, DTO ou route sensible n'est autorisé avant validation du protocole (voir `docs/protocole-acces-deverrouillage-v1.md`).

1. Compromission de deux serveurs sur trois : risque résiduel d'attaque hors ligne sur le code à 4 chiffres accepté, à écrire dans le modèle de menace.
2. La lecture exige une connexion au service KACHIMA.
3. Budget de 3 essais par message ; temporisation et verrouillage à spécifier.
4. Parts OPRF : trois domaines d'exploitation indépendants (hébergeurs, comptes, secrets distincts, authentification forte). Un montage mono-machine est réservé au développement, sans vrais messages.
5. Bibliothèque : libopaque / liboprf restent la piste de laboratoire, aucune bibliothèque n'est adoptée. Le paquet npm sous GPL-3.0 est exclu du lecteur web. Repli possible : opaque-ke sur un seul serveur avec clé en coffre, ce qui reviendrait sur la décision 1.
6. Stéganographie conservée : la photo porte le message chiffré. La limite de caractères sera réduite à la capacité robuste mesurée (environ 256 à 512 octets avant chiffrement et enveloppe), valeur à fixer par mesure.

Les licences et l'absence d'audit indépendant restent à traiter avant toute adoption.

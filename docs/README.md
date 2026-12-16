# Documentation de KACHIMA

Ce dossier regroupe les spécifications fonctionnelles, l'architecture, les décisions techniques et les exigences de sécurité du projet.

## Documents

- [État de référence du projet](ETAT-PROJET-KACHIMA.md) — source de vérité opérationnelle : validé, réalisé, en cours, restant et prochaine action exacte.
- [Spécification de sécurité — accès et déverrouillage V1](protocole-acces-deverrouillage-v1.md) — étude comparative et candidate OPAQUE : code à quatre chiffres, clé d’exportation côté client, menaces et limites de compromission.
- [Cahier des charges — module de dissimulation V1](specification-module-dissimulation-v1.md) — interface, critères d’acceptation et candidats, sans choix de méthode.
- [Dossier de revue cryptographique indépendante V1](dossier-revue-cryptographique-v1.md) — périmètre, état des preuves et questions pour le relecteur ; brouillon à valider avant envoi.
- [Orchestration applicative API V1](architecture-orchestration-applicative-v1.md) — responsabilités, séquences des trois opérations, dépendances bloquées et lots de réalisation.
- [Inventaire des ports applicatifs V1](ports-applicatifs-v1.md) — dépendances réutilisables, ports déjà présents et interfaces reportées car liées aux protocoles de sécurité.
- [Banc d'essai TOPRF](../security-lab/toprf/README.md) — tests isolés de la primitive OPRF à seuil 2-sur-3.
- [Banc d'essai DKG](../security-lab/dkg/README.md) — test isolé d'une cérémonie distribuée 2-sur-3 ; participants simulés en mémoire.
- [Évaluation libopaque/liboprf](../security-lab/libopaque/README.md) — build et tests standards amont ; le flux OPAQUE à seuil reste à valider.

- [Architecture fonctionnelle V1](architecture-fonctionnelle-v1.md) — parcours expéditeur/destinataire, rôle des composants, flux de données, règles retenues et points de sécurité à résoudre.
- [Architecture technique V1](architecture-technique-v1.md) — applications, stockage, bibliothèques partagées et ordre de réalisation.
- [ADR-001 — Service minimal de sécurité](decisions/ADR-001-service-securite-minimal.md) — contrôle des tentatives et autorisation d'accès, sans stockage des photos ni des messages.
- [ADR-002 — Socle technique](decisions/ADR-002-socle-technique.md) — orientation validée : React Native/Expo, React, Node.js/Fastify, PostgreSQL, Redis et TypeScript.
- [Étape 001 — Premier noyau métier](implementation-001-noyau-metier.md) — premiers contrats TypeScript et validations partagées.
- [Cycle de vie des messages V1](architecture-cycle-vie-v1.md) — états du message, première autorisation, sessions d'accès et points restant à spécifier.
- [Contrats de données du service de sécurité V1](contrats-donnees-service-securite-v1.md) — données reçues, conservées, vérifiées et retournées par le service minimal.
- [Contrats API V1](api-contrats-v1.md) — opérations d'enregistrement, d'autorisation de lecture et de révocation ; V1 validée fonctionnellement.
- [Modèle de persistance V1](modele-persistance-v1.md) — séparation PostgreSQL/Redis, données durables et temporaires, et prérequis avant stockage des données sensibles.
- [Exploitation PostgreSQL V1](exploitation-postgresql-v1.md) — variables d'environnement, TLS, pool de connexions et runner de migrations versionnées.
- [Schémas OpenAPI V1](openapi-v1.yaml) — formalisation des requêtes et réponses JSON, en maintenant opaques les champs cryptographiques non spécifiés.
- [Tests de contrats API V1](tests-contrats-api-v1.md) — périmètre des tests automatisés, commande d'exécution et limites de couverture.

Les documents de spécification distinguent les décisions retenues des hypothèses et des sujets qui nécessitent encore validation. Aucune garantie de sécurité ou de compatibilité avec les plateformes tierces ne doit être annoncée avant les tests correspondants.

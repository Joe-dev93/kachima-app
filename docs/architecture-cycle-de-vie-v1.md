# Cycle de vie des messages — V1

**Statut :** principes fonctionnels validés ; règles opérationnelles détaillées à compléter avant implémentation.  
**Périmètre :** états du message, accès de lecture et responsabilités du service minimal.

## 1. Principe validé

Le cycle de vie du message est distinct du cycle de vie des accès de lecture.

- L'état du message décrit sa disponibilité générale.
- L'état d'accès décrit les autorisations, tentatives et sessions de lecture.
- La première lecture ne rend pas automatiquement le message définitivement inaccessible : le mécanisme de nouvelle tentative avec chiffre supplémentaire reste à spécifier.

Cette séparation évite de confondre « première lecture effectuée » et « contenu détruit ou définitivement inutilisable ».

## 2. États du message

| État | Signification |
|---|---|
| `draft` | Message en préparation ; il n'est pas encore accessible au destinataire. |
| `active` | Message activé et susceptible d'être présenté à la lecture, sous réserve du contrôle d'accès. |
| `consumed` | Une première autorisation de lecture a été accordée. Cela ne signifie pas que le destinataire a effectivement lu ou compris le message. |
| `expired` | La période de validité du message est terminée. |
| `revoked` | L'expéditeur a révoqué l'accès au message. |

## 3. Transitions retenues

| Transition | Condition fonctionnelle |
|---|---|
| `draft → active` | Le message est préparé et activé pour être partagé. |
| `active → consumed` | Le service accorde la première autorisation de lecture après validation des contrôles requis. |
| `active → expired` | La date ou la durée de validité définie pour le message est atteinte. |
| `active → revoked` | L'expéditeur révoque l'accès. |

Les états `consumed`, `expired` et `revoked` ne reviennent pas à `active` dans le modèle actuel. Une éventuelle règle de réouverture après première lecture ne doit pas réactiver le message : elle relève du mécanisme distinct de contrôle des accès.

## 4. Première lecture et limite de ce que le serveur sait

Le lecteur Web traite la photo et le contenu déchiffré localement, conformément à l'orientation de confidentialité retenue.

Le service minimal peut enregistrer qu'une autorisation a été accordée. En revanche, il ne peut pas déduire avec certitude que le navigateur a effectivement terminé le déchiffrement, affiché le texte ou que la personne l'a lu.

Dans les spécifications et l'interface, `consumed` doit donc signifier **première autorisation accordée**, et non « lecture humaine confirmée ».

## 5. Séparer le message des sessions d'accès

Le statut du message ne suffit pas à décrire toutes les opérations de lecture. Un modèle distinct devra représenter au minimum, selon le protocole final :

- les demandes d'accès ;
- les tentatives acceptées ou refusées ;
- la première autorisation ;
- les sessions ou jetons d'autorisation ;
- le compteur et l'état du mécanisme de chiffre supplémentaire ;
- les blocages temporaires et les limites de tentatives.

Ces données doivent être minimisées et conservées uniquement pendant la durée nécessaire à la sécurité et au fonctionnement.

## 6. Nouvelle tentative après la première lecture

L'exigence imaginée et conservée pour étude est la suivante : après la première lecture, toute nouvelle tentative doit demander un chiffre aléatoire supplémentaire ; chaque nouvelle tentative ajoute un chiffre supplémentaire, selon une règle qui reste à définir.

Cette exigence n'est pas encore un protocole de sécurité. Il faudra notamment spécifier :

- comment le chiffre est généré et communiqué ;
- comment le lecteur et le service vérifient la progression ;
- comment éviter qu'une séquence soit confondue avec un code valide ;
- comment limiter les essais et empêcher le rejeu ;
- quelles sont les limites pratiques de longueur et de nombre de tentatives.

Ce mécanisme ne peut pas empêcher la copie préalable de l'image, la conservation du contenu déchiffré ou les captures d'écran. Il ne doit pas être présenté comme une garantie contre ces actions.

## 7. Expiration et révocation

Les états `expired` et `revoked` doivent empêcher toute nouvelle autorisation de lecture.

Les valeurs précises suivantes restent à décider avant le développement :

- durée de validité par défaut ;
- éventuelle date d'expiration choisie par l'expéditeur ;
- moment exact à partir duquel l'expiration est calculée ;
- possibilité et modalités de révocation depuis l'application de l'expéditeur ;
- durée de conservation des métadonnées de révocation et d'expiration.

Aucune durée n'est fixée dans cette version.

## 8. Règles à respecter lors de l'implémentation

1. Une transition d'état doit être contrôlée côté serveur lorsqu'elle conditionne une autorisation.
2. Une autorisation ne doit jamais être accordée à un message expiré ou révoqué.
3. La première autorisation fait passer le message de `active` à `consumed`.
4. Les accès ultérieurs éventuels sont gérés par le modèle de sessions et de challenges, sans remettre le message à l'état `active`.
5. Le serveur ne reçoit ni la photo, ni le paquet secret embarqué, ni le message en clair.
6. Les règles de concurrence (deux demandes simultanées) devront être traitées de manière atomique pour éviter plusieurs premières autorisations contradictoires.

## 9. Ce qui reste à spécifier

Avant de coder le cycle de vie et l'API, il reste à définir :

- le protocole précis des nouvelles tentatives et du chiffre supplémentaire ;
- la politique de durée de validité ;
- la durée et les conditions des sessions d'accès ;
- le comportement en cas de demandes simultanées ou d'interruption réseau ;
- les métadonnées strictement nécessaires et leur durée de conservation.

Ce document fixe les principes de séparation des états et des accès. Il ne constitue pas encore une spécification complète du protocole d'autorisation.

# Architecture candidate v0.1.0

Proposition sous mandat, non adoptée et sans capacité activée. Références : exigences adoptées en #4, modèle candidat #5, ticket #8.

## Topologie et décision

Le plan de contrôle est un monolithe modulaire : une API pour les deux interfaces, un magasin transactionnel, un ordonnanceur récupérable et des modules à propriétaire de données explicite. Le processus qui exécute du code client n'est **pas** dans ce monolithe. Il n'a ni session GitHub, ni jeton de modèle, ni accès au magasin de contrôle. Le vérificateur utilise un environnement, un rôle et des droits distincts de l'auteur. Les adaptateurs GitHub et modèles gardent leurs identités de service dans la passerelle, jamais dans l'environnement du projet.

Alternatives : un monolithe sans frontière de processus ne satisfait pas l'isolation ; des microservices dès le MVP multiplieraient les transactions distribuées, les identités de service et les coûts d'exploitation. Réexaminer si une exigence mesurée de capacité, séparation administrative ou disponibilité l'impose. Séparer d'abord le composant dont la frontière est démontrée, pas toutes les tables. Le nombre de processus et de magasins n'est pas une règle normative.

## Contrats et propriétaires

| Code | Module | Contrat ou responsabilité |
|---|---|---|
| UI | Interfaces/API | Les deux interfaces authentifient et traduisent vers les mêmes commandes typées et vues filtrées. Le texte libre devient proposition, jamais approbation. |
| GOV | Gouvernance | Vérifie acteur et portées, versions adoptées, contestations de mandat et générations courantes. Seul propriétaire des décisions et générations ; autorisations refusées si la preuve est absente. |
| PROJ | Projets | Découverte et diagnostic bornés ; tient le jumeau, ses provenances, la révision Git et ses lacunes. Invalide avant d'autoriser une action dépendante. |
| ORCH | Production | Accepte un contrat autorisé, construit un plan et résout les dépendances ; journalise les transitions et actes d'arbitrage. Ne reçoit pas de secret fournisseur. |
| ORG | Organisation | Registre stable des agents et affectations ; adaptateur de modèle remplaçable. Une évaluation n'est pas une autorisation. |
| RES | Ressources | Alloue et réserve par plafond et unité, sérialise la concurrence ; rapproche les consommations sans doubler une allocation. |
| GW | Passerelle | Émet des actions typées bornées à cible et digest ; possède l'intention durable, la décision de départ et la réconciliation. Aucun shell générique via ce contrat. |
| ISO | Exécution isolée | Environnement éphémère, entrées autorisées, quotas, sorties structurées, arrêt observable et accès réseau refusé par défaut. |
| QA | Qualité et livraison | Vérifie indépendance et fraîcheur du dossier et du commit ; formule une demande de publication soumise à GOV/GW. Ne fusionne ni ne déploie. |
| KB | Connaissances | Statuts et preuves, contestation, dépendances, isolation des périmètres, sélection contrôlée pour export. |
| SUP | Supervision | Vues filtrées, incidents et demandes d'arrêt/reprise à GOV. N'accorde pas directement de droit. |
| DATA | Persistance | Transactions, contraintes, journal et boîte d'envoi durable. Les écritures passent par le module propriétaire ; projections reconstruisibles. |
| OPS | Continuité | Installation reproductible et restauration sous contrôle humain, avec état courant de révocation et suppression. |

Une commande sensible porte identifiant idempotent, identité authentifiée et périmètre, révision attendue, versions du contrat et des politiques, digest du contenu, et corrélation. La clé de déduplication inclut type de commande, identité authentifiée et périmètre. Même clé et même digest ne réexécutent rien. Seul un contrôle actuel d'accès à la réponse autorise la restitution d'un reçu mémorisé ; une révocation ou déconnexion renvoie un refus sans résultat ni métadonnées sensibles. Un digest différent est refusé. Les événements servent à observer/rejouer les projections ; ils ne rouvrent pas les permissions. Les identifiants de périmètre participent aux clés et contraintes de stockage. Journaux sans secrets ; pièces sensibles référencées par identifiant, soumises à leur rétention et politique d'accès.

## Incrément observable

Demande → proposition lisible → consentement vérifié → contrat → plan borné → exécution sur fixture isolée → dossier d'épreuves indépendant → demande de publication contrôlée → reçu vérifié. Au début, substituer aux services externes des doubles déterministes, dont au moins deux périmètres pour prouver le cloisonnement. Aucun branchement réel avant les contrôles correspondants.

Voir [contrôles](controls.md), [modèle de menace](threat-model.md), [matrice](mvp-traceability.md) et [livraison](delivery.md).

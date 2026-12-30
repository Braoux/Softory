# Modèle du domaine — v0.1.0 (brouillon)
Références : constitution adoptée, cahier des charges v0.1.0 adopté (PR #4). Ce document ne préscrit ni services, ni stockage, ni langage. Les frontières ci-dessous sont conceptuelles.

## Contextes et responsabilités
| Contexte | Concepts | Responsabilité |
|---|---|---|
| Gouvernance | Instance, Autorité, Politique, Autorisation, Approbation, Révocation | Décider des droits effectifs indépendamment des agents |
| Projets | Projet, Ressource, Connecteur, ContratProjet, Jumeau, Observation | Décrire périmètre et état connu |
| Production | Objectif, Proposition, Mission, ContratMission, Tâche, Plan, Dépendance | Transformer objectif autorisé en résultat |
| Organisation | Agent, Rôle, Compétence, Affectation, Équipe, Modèle | Constituer et adapter les équipes |
| Ressources | Budget, Allocation, Réservation, Consommation, Limite | Empêcher double dépense et dépassement |
| Exécution | Capacité, Environnement, DemandeAction, DécisionContrôle, Effet | Contrôler et tracer les actions |
| Qualité | Critère, Preuve, Vérification, Livrable, DécisionValidation | Établir la réussite sans auto-validation |
| Connaissances | Mémoire, Connaissance, Provenance, Contestation, RetourExpérience | Qualifier et cloisonner |
| Collaboration | Message, Décision, Arbitrage | Authentifier la provenance et documenter les désaccords sans pouvoir de mandat |
| Supervision | Événement, Journal, Interruption, Incident, PointContrôle | Observer, arrêter, réconcilier |

## Relations et identités
Une instance possède des projets et des politiques versionnées. Un projet référence des ressources, sans en déduire les droits; une ressource peut être partagée. Un objectif produit des propositions; une proposition approuvée peut donner naissance à une mission. Une mission possède un contrat versionné, un responsable, un plan et un budget; une sous-mission possède son propre contrat et un parent unique. Une tâche est une unité de travail interne, pas nécessairement un mandat autonome. Un agent possède une identité stable et des affectations contextualisées; une affectation associe rôle, mission et droits bornés. Une équipe regroupe des affectations. Un modèle est interchangeable, pas une identité. Une preuve référence un critère, un artefact et sa révision. Un livrable peut avoir plusieurs preuves; validation de mission, intégration et déploiement sont distincts.

## Invariants et transitions
- Autorisation effective = intersection des politiques et contrats valides; absence ou incertitude implique refus. Une décision de contrôle ne constitue pas un droit permanent.
- Toute mission exécutée possède un contrat approuvé; modification significative exige nouvelle autorisation. Sous-mission : droits inclus dans parent, budget réservé, profondeur et tentatives bornées.
- Budget : disponible = plafond moins consommations et engagements encore réservés, sans double comptage; coût incertain réservé conservativement. Une réservation n'est libérée qu'après réconciliation.
- Agent : créé → disponible → affecté → disponible; suspension ou archivage selon autorité. Réaffectation ne réutilise pas les droits expirés.
- Mission : proposée → autorisée → planifiée → en cours → en vérification → validée ou échouée. Blocage, suspension et annulation possibles selon état; reprise exige contrôle du mandat et réconciliation. Validation ne signifie pas livraison externe réussie.
- Action : demandée → contrôlée → refusée ou réservée → engagée → résultat connu ou incertain → réconciliée. Révocation bloque les engagements nouveaux et déclenche confinement des opérations engagées.
- Preuve : collectée → vérifiée ou rejetée; obsolescence si révision ou conditions pertinentes changent. Vérificateur distinct de l'exécutant; aucun contrôle obligatoire non satisfait ne permet validation.
- Connaissance : hypothèse, observée, vérifiée, contestée, obsolète ou invalidée. Statut et provenance explicites; contestation ne suspend pas automatiquement une règle.
- Mémoire : institution, projet, agent, mission, travail; accès et conservation contextualisés. Aucun transfert privé implicite.

## Événements conceptuels
ProjetConnecté, DiagnosticÉtabli, GouvernanceApprouvée, PropositionÉmise, MissionAutorisée, AgentAffecté, SousMissionDéléguée, BudgetRéservé, ActionRefusée, ActionEngagée, EffetIncertain, PreuveVérifiée, CritèreÉchoué, MissionValidée, LivrablePublié, MandatRévoqué, InterruptionDemandée, ConnaissanceContestée, ProjetDéconnecté. Chaque événement significatif porte identité, contexte, acteur, corrélation, version et provenance; un événement ne confère pas d'autorité.

## Questions à approfondir
Frontières transactionnelles des réservations et révocations; sémantique des effets externes; granularité des critères et preuves; modèle de menace; contrats d'interopérabilité. Les agrégats, diagrammes détaillés, règles de concurrence et scénarios négatifs seront développés dans les documents associés. Aucun choix d'architecture arrêté.


Les [transitions de référence](transitions.md) précisent les messages, les gardes et les scénarios de concurrence. Elles font foi sur les descriptions résumées. Le modèle reste candidat.

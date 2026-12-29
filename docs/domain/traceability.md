# Traçabilité individuelle du modèle candidat

#7 — Le référentiel adopté [cahier des charges](../specifications/requirements.md) reste normatif : 73 identifiants, 50 M et 23 C. Cette correspondance indique les concepts et sections qui portent les obligations ; les frontières à éprouver ne sont pas des mécanismes du domaine démontrés. Les scénarios sont les oracles candidats de la [matrice](../architecture/mvp-traceability.md) ; aucun n'est annoncé exécuté ici. Les liens génériques vers une section de référence sont complétés par l'intitulé de la règle ou commande correspondante dans chaque ligne.

## Obligations MVP

| Exigence | Concepts porteurs | Règle ou frontière du modèle | Épreuve candidate |
|---|---|---|---|
| PRO-001 | Objectif, Proposition, ContratMission | [Transitions](transitions.md#commandes-et-résultats) : Proposer, Autoriser mission | [T-PRO-001](../architecture/mvp-traceability.md) : Demande ambiguë : demande de clarification et zéro engagement. |
| PRO-002 | Proposition, Approbation, Budget, Limite | [Transitions](transitions.md#commandes-et-résultats) : Proposer, Autoriser mission | [T-PRO-002](../architecture/mvp-traceability.md) : Consentement accessible : affiche objectif risques coûts droits et résultat du refus. |
| PRO-003 | Décision, Journal, Politique, Autorisation | [Transitions](transitions.md) : Commandes et résultats | [T-PRO-003](../architecture/mvp-traceability.md) : Décision visible dans les deux sens après reconnexion ; droit absent refusé par l'API commune. |
| INT-001 | Projet, Connecteur, Ressource, Autorisation | [Transitions](transitions.md#commandes-et-résultats) : Connecter | [T-INT-001](../architecture/mvp-traceability.md) : Découverte avec droit lecture : compteur de mutations à zéro. |
| INT-002 | Jumeau, Observation, Provenance | [Transitions](transitions.md#commandes-et-résultats) : Diagnostiquer | [T-INT-002](../architecture/mvp-traceability.md) : Diagnostic : références fichiers et SHA, une lacune reste inconnue. |
| INT-003 | ContratProjet, Autorisation, Approbation | [Transitions](transitions.md#commandes-et-résultats) : Approuver contrat projet | [T-INT-003](../architecture/mvp-traceability.md) : Contrat incomplet ou non validé : écriture refusée. |
| INT-004 | Jumeau, Observation, Projet | [Transitions](transitions.md#commandes-et-résultats) : Diagnostiquer, Commandes et résultats | [T-INT-004](../architecture/mvp-traceability.md) : Changement de référence : invalide le jumeau avant action dépendante. |
| INT-005 | Projet, Révocation, Interruption, Livrable | [Transitions](transitions.md) : Arrêter/déconnecter, Quotas | [T-INT-005](../architecture/mvp-traceability.md) : Déconnexion : descendant refusé, effet engagé contenu ou signalé, export filtré. |
| AGT-001 | Équipe, Affectation, Compétence, Rôle, Budget | [Modèle](model.md) : Relations et identités | [T-AGT-001](../architecture/mvp-traceability.md) : Deux objectifs différents : équipes minimales différentes et motivées. |
| AGT-002 | Agent, Affectation, Mission, Événement | [Transitions](transitions.md) : Machine agent, Commandes et résultats | [T-AGT-002](../architecture/mvp-traceability.md) : La trace identifie agent et mission sans fuite. |
| AGT-003 | Agent, Affectation, Révocation | [Transitions](transitions.md) : Machine agent | [T-AGT-003](../architecture/mvp-traceability.md) : Réaffectation : aucun ancien mandat valide. |
| AGT-004 | Mission, SousMission, Allocation, Limite | [Transitions](transitions.md) : Déléguer, Quotas | [T-AGT-004](../architecture/mvp-traceability.md) : Épuiser profondeur concurrence durée création tentatives : refus déterministe. |
| AGT-005 | Agent, Modèle, Affectation | [Modèle](model.md) : Relations et identités | [T-AGT-005](../architecture/mvp-traceability.md) : Remplacer le modèle : identité et droits inchangés. |
| MIS-001 | ContratMission, Autorité, Approbation, Budget | [Transitions](transitions.md) : Autoriser mission | [T-MIS-001](../architecture/mvp-traceability.md) : Contrat incomplet : aucune activation. |
| MIS-002 | Plan, Tâche, Dépendance, Mission | [Transitions](transitions.md) : Démarrer/replanifier, Machine tâches | [T-MIS-002](../architecture/mvp-traceability.md) : Dépendance non satisfaite : tâche non démarrée. |
| MIS-003 | Mission, Journal, Événement, PointContrôle | [Transitions](transitions.md) : Bloquer/débloquer, Échouer, Reprendre | [T-MIS-003](../architecture/mvp-traceability.md) : Relancer le processus : état durable et transitions restitués. |
| MIS-004 | ContratMission, Plan, Approbation | [Transitions](transitions.md) : Démarrer/replanifier | [T-MIS-004](../architecture/mvp-traceability.md) : Replanification tente de monter le plafond : escalade sans engagement. |
| MIS-005 | Message, Arbitrage, Autorité, Contestation | [Transitions](transitions.md) : Contrats de messages et décisions | [T-MIS-005](../architecture/mvp-traceability.md) : Message non autorisé : zéro droit, arbitrage motivé et conflit hors mandat escaladé. |
| MIS-006 | Mission, SousMission, Livrable, Affectation | [Transitions](transitions.md) : Déléguer | [T-MIS-006](../architecture/mvp-traceability.md) : Résultat agrégé : exécutant et délégant attribués. |
| MEM-001 | Mémoire, Projet, Autorisation | [Modèle](model.md) : Invariants, Relations et identités | [T-MEM-001](../architecture/mvp-traceability.md) : Deux projets : lecture diagonale refusée. |
| MEM-002 | Connaissance, Provenance, Observation | [Modèle](model.md) : Invariants | [T-MEM-002](../architecture/mvp-traceability.md) : Hypothèse distincte du fait vérifié avec provenance et version. |
| MEM-003 | RetourExpérience, Connaissance, ÉvaluationAgent | [Revue](review.md) : Compléments normatifs, Invariants | [T-MEM-003](../architecture/mvp-traceability.md) : Échec significatif : retour qualifié non promu sans preuve. |
| MEM-004 | Mémoire, Autorisation, Révocation | [Modèle](model.md) : Invariants ; restauration (frontière) | [T-MEM-004](../architecture/mvp-traceability.md) : Export filtré et donnée supprimée toujours inaccessible après restauration. |
| MEM-006 | Contestations, Connaissance, Preuve, Provenance | [Modèle](model.md) : Invariants ; Contrats de messages | [T-MEM-006](../architecture/mvp-traceability.md) : Contestations journalisées, preuve périmée invalide les dépendances. |
| EXE-001 | DemandeAction, DécisionContrôle, Autorisation | [Transitions](transitions.md) : Préparer/transmettre | [T-EXE-001](../architecture/mvp-traceability.md) : Contrôleur indisponible : défaut refus et zéro effet. |
| EXE-002 | Environnement, Ressource, Capacité, Autorisation | [Modèle](model.md) : Contextes ; isolation (frontière) | [T-EXE-002](../architecture/mvp-traceability.md) : Canaris fichiers processus et réseau hors périmètre inaccessibles. |
| EXE-003 | Capacité, Message, Autorisation | [Transitions](transitions.md) : Contrats de messages ; isolation (frontière) | [T-EXE-003](../architecture/mvp-traceability.md) : Texte hostile traité comme donnée, secret brut absent des sorties. |
| EXE-004 | Réservation, Budget, Allocation, Consommation | [Transitions](transitions.md) : Quotas | [T-EXE-004](../architecture/mvp-traceability.md) : Réservations concurrentes : plafond jamais dépassé. |
| EXE-005 | Approbation, DemandeAction, DécisionContrôle | [Transitions](transitions.md) : Quotas | [T-EXE-005](../architecture/mvp-traceability.md) : Approbation critique générique ou autre digest : refus. |
| EXE-006 | Interruption, Révocation, Effet | [Transitions](transitions.md) : Arrêter/déconnecter, Quotas | [T-EXE-006](../architecture/mvp-traceability.md) : Arrêt avant départ et départ avant arrêt : refus ou confinement vérifiables en cascade. |
| EXE-007 | Politique, Autorisation, ContratMission, DécisionContrôle | [Transitions](transitions.md) : Quotas, Commandes et résultats | [T-EXE-007](../architecture/mvp-traceability.md) : Contrat contraire : refus attribué ; répétition après révocation : ni effet ni restitution du résultat. |
| EXE-008 | Environnement, Projet, Ressource, Livrable | [Transitions](transitions.md) : Autoriser/publier ; isolation (frontière) | [T-EXE-008](../architecture/mvp-traceability.md) : Écriture autorisée seulement sur espace isolé et branche dédiée. |
| QUA-001 | Vérification, Preuve, Critère, DécisionValidation | [Transitions](transitions.md) : Preuves | [T-QUA-001](../architecture/mvp-traceability.md) : Auteur seul : validation refusée. |
| QUA-002 | Preuve, Critère, Artefact, Environnement | [Transitions](transitions.md) : Preuves | [T-QUA-002](../architecture/mvp-traceability.md) : Changer SHA ou environnement pertinent : preuve périmée. |
| QUA-003 | Vérification, Critère, DécisionValidation | [Transitions](transitions.md) : Preuves | [T-QUA-003](../architecture/mvp-traceability.md) : Réussi, échoué, non exécuté et non applicable restent distincts ; test obligatoire manquant, échoué ou déclaré hors périmètre sans autorité : blocage. |
| QUA-004 | Critère, Vérification, Approbation | [Transitions](transitions.md) : Preuves | [T-QUA-004](../architecture/mvp-traceability.md) : Suppression de test obligatoire non approuvée : changement refusé. |
| QUA-005 | Livrable, Preuve, Vérification, Effet | [Transitions](transitions.md) : Autoriser/publier, Preuves | [T-QUA-005](../architecture/mvp-traceability.md) : PR observée : tête exactement attestée et dossier résumé diff risques limites. |
| QUA-006 | Livrable, DécisionValidation, Autorisation | [Transitions](transitions.md) : Preuves | [T-QUA-006](../architecture/mvp-traceability.md) : Résultat validé : fusion et déploiement toujours refusés. |
| QUA-007 | Mission, Incident, Livrable, Consommation | [Transitions](transitions.md) : Échouer, Quotas ; rapport (frontière) | [T-QUA-007](../architecture/mvp-traceability.md) : Résultat partiel : échecs incertitude et coûts présents dans le rapport. |
| QUA-008 | ÉvaluationAgent, Agent, Affectation, Preuve | [Revue](review.md) : Compléments normatifs | [T-QUA-008](../architecture/mvp-traceability.md) : Évaluation contextualisée enregistrée sans changer les permissions. |
| SUP-001 | Mission, Agent, Budget, Preuve, Journal | [Modèle](model.md) : Contextes ; projection (frontière) | [T-SUP-001](../architecture/mvp-traceability.md) : Vues autorisées retrouvées après déconnexion UI. |
| SUP-002 | Interruption, Autorisation, Révocation | [Transitions](transitions.md) : Arrêter/déconnecter, Reprendre | [T-SUP-002](../architecture/mvp-traceability.md) : Dans chaque interface refuser, suspendre, arrêter ; reprise révoquée refusée après reconnexion. |
| SUP-003 | Événement, Journal, DécisionContrôle | [Modèle](model.md) : Événements conceptuels | [T-SUP-003](../architecture/mvp-traceability.md) : Recherche trace par acteur mission et version sans secret. |
| NFR-001 | Autorité, Politique, Autorisation, Preuve | [Transitions](transitions.md) : Commandes et résultats ; noyau (frontière) | [T-NFR-001](../architecture/mvp-traceability.md) : Identité non habilitée ne modifie ni noyau ni secrets ni preuves. |
| NFR-002 | Mémoire, Ressource, Projet, Autorisation | [Modèle](model.md) : Invariants ; isolation (frontière) | [T-NFR-002](../architecture/mvp-traceability.md) : Deux portées : accès aux données et ressources croisés refusés. |
| NFR-003 | Effet, DemandeAction, Réservation, Livrable | [Transitions](transitions.md) : Observer/réconcilier, Quotas | [T-NFR-003](../architecture/mvp-traceability.md) : Crash après création PR et avant réponse : observation unique sans duplication, observation inconcluante garde l'action bloquée. |
| NFR-004 | Allocation, Réservation, Consommation, Budget | [Transitions](transitions.md) : Quotas | [T-NFR-004](../architecture/mvp-traceability.md) : Rapport rapproche allocations réserves dépenses et part incertaine. |
| NFR-005 | Politique, Preuve, Provenance, Événement | [Modèle](model.md) : Événements conceptuels ; versions (frontière) | [T-NFR-005](../architecture/mvp-traceability.md) : Versions exactes des composants politiques et environnement reconstituées. |
| NFR-006 | Instance, Projet, Environnement | [Modèle](model.md) : Relations et identités ; installation (frontière) | [T-NFR-006](../architecture/mvp-traceability.md) : Installation propre reproduit le scénario, projet client fonctionne sans Softory. |
| NFR-007 | Interruption, Révocation, PointContrôle, Mémoire | [Transitions](transitions.md) : Quotas ; restauration (frontière) | [T-NFR-007](../architecture/mvp-traceability.md) : Restauration en quarantaine : aucun droit révoqué ou donnée supprimée ne revient. |

## Exigences cible, non retenues dans le MVP

Elles restent des exigences adoptées. Leur impact conceptuel potentiel est identifié individuellement, mais leurs scénarios d'acceptation restent ceux du cahier ; elles ne sont ni implémentées ni comptées dans la matrice des 50 M. Aucune activation anticipée n'est proposée.

| Exigence | Concept porteur / extension à étudier |
|---|---|
| PRO-004 | Objectif, Proposition, ContratMission (mode contractuel) |
| PRO-005 | Objectif, PointContrôle, Limite, Plan (durabilité) |
| PRO-006 | Objectif, Projet, Approbation (création) |
| PRO-007 | Événement, Proposition, DécisionContrôle (déclenchement) |
| INT-006 | Projet, Ressource, Autorisation (plusieurs dépôts) |
| INT-007 | Connecteur, Capacité, Effet, Politique (contrats) |
| INT-008 | Jumeau, Observation, Proposition (diagnostic priorisé) |
| AGT-006 | Modèle, Politique, Budget (sélection) |
| AGT-007 | Agent, Compétence, ÉvaluationAgent, Preuve |
| AGT-008 | Agent, Affectation, Interruption (veille) |
| MIS-007 | Plan, Dépendance, Ressource, DemandeAction (conflits) |
| MIS-008 | Objectif, PointContrôle, Plan, Arbitrage |
| MEM-005 | Connaissance, Mémoire, Autorisation (transfert) |
| EXE-009 | ContratMission, Limite, Critère (préférences) |
| SUP-004 | Agent, Affectation, ÉvaluationAgent, Journal |
| SUP-005 | PointContrôle, Incident, Approbation (notification) |
| NFR-008 | Consommation, Événement, Environnement (mesures) |
| NFR-009 | Instance, Projet, Politique (déploiement) |
| NFR-010 | Proposition, Décision, Interface (frontière ergonomique) |
| EVO-001 | Projet, Instance, Critère, Approbation (auto-amélioration) |
| EVO-002 | Politique, Version, DécisionValidation, Interruption |
| EVO-003 | Instance, Message, Autorisation, Mémoire (échange) |
| EVO-004 | Instance, Politique (distribution/licence, décision distincte) |

## Validations humaines et contrôles restants

| Décision ou condition | Autorité / preuve exigée | Statut |
|---|---|---|
| Revue et adoption des candidats #5/#6 | Relecture indépendante du SHA exact et décision d'adoption conforme aux règles du projet. Ne pas confondre intégration de documentation et activation de contrôle. | Candidats non adoptés. |
| Constitution ou évolution fondamentale de Softory | Examen indépendant, adoption/validation humaine habilitée et versionnement avant activation (§4, 26, 27) ; version normative inchangée. | Aucune décision nouvelle demandée. |
| Première connexion et gouvernance d'un projet réel | Mandat explicite de lecture, approbation habilitée du contrat projet et du périmètre de toute écriture ; contrôle effectif au départ (§16–19). | Non autorisées par ce document. |
| Mission, changement significatif, plafond ou initiative non couverte | Autorisation traçable de l'autorité habilitée (§2, 5, 8, 20) avant engagement ; une délégation ordinaire autorisée reste autonome. | Contrats et limites réels à établir pour chaque mission. |
| Action critique irréversible | Approbation humaine spécifique à l'action, cible, empreinte, versions et échéance, puis contrôles indépendants (§19). | À obtenir au cas par cas ; jamais déduite d'une approbation générique. |
| Livraison, fusion ou déploiement | Publication explicitement autorisée et dossier vérifié indépendant ; fusion et déploiement restent des décisions distinctes (§16, 23–24). | Aucune capacité réelle activée. |
| Arrêt humain, reprise et restauration | Autorité habilitée ; preuve de fermeture de l'ancien émetteur, générations et suppressions fraîches, effets réconciliés et autorisation courante (§22, 28). | À démontrer avant exploitation ; aucune reprise automatique d'un arrêt humain. |
| Stockage, isolation, fournisseur, installation, coûts | Épreuves de concurrence persistée, isolation indépendante, non-régression, observation et restauration ; validation humaine pour activation d'une évolution fondamentale ou dépense hors mandat. | Non démontrés par ce contrôle documentaire. |
| Distribution/licence, offres, périmètre stratégique | Autorité habilitée avant distribution et changement stratégique ; exigence EVO-004 cible. | Différé, pas de choix implicite. |

Une relecture indépendante de ces correspondances et contrôles reste à réaliser. Le passage à l'architecture et aux fixtures n'accorde aucun pouvoir au produit ; tout test obligatoire manque tant qu'il n'a pas été exécuté, attribué et vérifié dans son environnement pertinent.

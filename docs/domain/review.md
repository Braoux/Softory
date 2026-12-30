# Revue du modèle du domaine
Statut : revue du rédacteur, non indépendante. Référentiel : constitution et exigences v0.1.0 adoptées.
| Famille | Concepts porteurs | Points à vérifier en architecture |
|---|---|---|
| PRO, INT | Objectif, Proposition, Projet, ContratProjet, Jumeau | Autorisation préalable, fraîcheur, restitution |
| AGT, MIS | Agent, Affectation, Mission, Plan, SousMission | Évaluation automatique, arbitrage, limites de création |
| MEM | Connaissance, Contestation, Mémoire | Cloisonnement, conservation, réévaluation |
| EXE | Action, Mandat, Réservation, Effet | Course révocation/engagement, confinement |
| QUA | Critère, Preuve, Vérification, Livrable | Indépendance, invalidation, évaluation contextualisée |
| SUP, NFR | Incident, Journal, Interruption | Reprise, audit, restauration |
| EVO | Instance, PolitiqueVersion, Proposition | Adoption humaine, isolation des expérimentations |

## Compléments normatifs du modèle
ÉvaluationAgent : référence agent, affectation, résultats vérifiés, difficulté, contraintes, coûts, incertitude et date; produite automatiquement à la clôture d'une mission, sans conférer de droits.
Arbitrage : options, critères, preuves, incertitudes, autorité, décision et justification; escalade si autorité insuffisante.
Limite : plafond de création, profondeur, concurrence, durée, tentatives et ressources; contrôlée avant chaque engagement pertinent.
ContratProjet : objectifs, responsabilités, permissions, restrictions, limites et supervision.
Interruption : portée, autorité, date, droits dérivés révoqués, opérations engagées, effets résiduels et état de confinement.
Une action signalée comme non confinée reste un incident ouvert, jamais un arrêt réussi.
La proposition ne doit pas être réutilisée pour des activations multiples hors mandat explicitement prévu.
## Limites
La correspondance ci-dessus est un résumé par famille ; la [traçabilité individuelle](traceability.md) complète ce résumé avec les 50 exigences MVP, les 23 exigences cible différées et les validations humaines restantes. Cette correspondance n'est pas une preuve d'exécution. Les garanties de concurrence, de contrôle indépendant et de confinement restent à démontrer par conception et tests. Adoption du modèle non présumée.

## Contrôle documentaire après revue initiale

La [spécification des transitions](transitions.md) traite les lacunes identifiées sur la première révision : provenance des messages, contrôle des effets irréversibles, concurrence des réservations et arrêts, preuve et publication. Les scénarios sont des oracles proposés ; aucune exécution de tests logiciels ni validation indépendante de cette nouvelle révision n'est revendiquée.

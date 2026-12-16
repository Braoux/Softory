# Agrégats et invariants
Frontières logiques de cohérence, non prescriptions de stockage.
| Agrégat | Racine et objets | Invariant |
|---|---|---|
| Gouvernance | PolitiqueVersion, Mandat, Approbation, Révocation | Autorité valide et intersection des droits |
| Projet | Projet, ContratProjet, RéférenceRessource | Pas de modification avant contrat valide |
| Mission | Mission, ContratVersion, Critère, PlanVersion | Contrat approuvé, transitions autorisées |
| Organisation | Agent, Affectation, Équipe | Identité stable, droits contextualisés |
| Budget | CompteAllocation, Réservation, Consommation | Aucun engagement au-delà du disponible |
| Action | DemandeAction, DécisionContrôle, Tentative, Effet | Autorisation fraîche avant engagement |
| Qualité | DossierPreuves, Vérification, DécisionValidation | Critères obligatoires satisfaits sur révision exacte |
| Connaissance | Entrée, Provenance, Contestation | Statut explicite, accès borné |
| Supervision | Incident, DemandeArrêt, PointContrôle | Arrêt indépendant et état durable |
| Collaboration | Message, Contestation, Arbitrage | Aucun message ne s'attribue d'autorité ; décisions motivées et attribuées |

Les identifiants sont stables et opaques; les références incluent instance et périmètre. Les contrats et politiques adoptés sont immuables par version. Les changements utilisent une nouvelle version et un contrôle de concurrence. Une mission peut référencer plusieurs versions historiques mais une seule version active. Les preuves sont liées à la révision vérifiée, pas seulement au nom de branche.

## Cohérence transverse
L'autorisation, la réservation et l'engagement d'action nécessitent une garantie de non-contournement face à la concurrence. La conception technique devra démontrer cette garantie; aucun protocole distribué n'est choisi. Une révocation invalide les engagements futurs et déclenche confinement; un effet externe déjà engagé peut rester incertain. Aucun succès externe ne peut être déduit d'un timeout. La réconciliation précède toute répétition. Les allocations enfants sont des réservations du parent, jamais de nouveaux plafonds. Une consommation est imputée une seule fois à chaque niveau de consolidation.
## Cardinalités
Instance 1:N Projet; Projet N:M Ressource (via lien autorisé); Projet 1:N Objectif; Objectif 1:N Proposition; Proposition 0:N Mission (chaque activation explicitement autorisée); Mission 0:N SousMission avec parent unique et arbre acyclique; Mission 1:N ContratVersion; Mission 0:N Tâche; Agent 0:N Affectation; Affectation N:1 Mission; Critère 0:N Preuve; Preuve N:1 Révision; Mission 0:N Livrable. Un message est immuable et vise un destinataire (acteur ou rôle résolu dans son contexte) ; un arbitrage référence une ou plusieurs contestations et zéro ou une décision tant qu'il n'est pas résolu. Les relations ne confèrent jamais de permissions.
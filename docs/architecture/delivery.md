# Plan de réalisation candidat
1. Socle reproductible, identité, politiques et stockage durable.
2. Contrats de mission, budget et passerelle avec tests de concurrence et refus.
3. Connecteur dépôt en lecture, découverte et jumeau minimal.
4. Exécution isolée, agents dynamiques, délégation bornée.
5. Preuves, validation indépendante et publication PR.
6. Conversation, tableau de bord, arrêt et reprise.
7. Trois scénarios MVP et tests négatifs du cahier des charges.
Chaque incrément possède des tests et ne peut exposer de capacité non protégée. Les interfaces minimales peuvent être développées dès le premier incrément.
## ADR à produire
Langage et runtime; stockage transactionnel; isolation et réseau; ordonnanceur durable; contrat modèles; connecteur GitHub; identité et secrets; observabilité; licence. Comparer options selon compétences, portabilité, sécurité, coûts et simplicité. Aucun choix définitif à ce stade.
## Critères de revue
Tracer les 50 exigences MVP vers modules et tests; préciser modèle de menace, frontière de confiance et garanties de concurrence; vérifier stratégie de restauration et limites de coût. Revue indépendante à organiser avant adoption si exigée par le risque.
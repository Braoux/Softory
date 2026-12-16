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

## Barrières par incrément

Commencer par un socle local sans secrets, accès réseau à l'exécution ni fournisseur réel. Enchaîner un scénario simulé bout en bout avec doubles et preuve de contrôle, puis seulement le connecteur lecture sur dépôt de démonstration autorisé. Le bac d'essai de publication doit être distinct d'un projet réel et de Softory lui-même. Une PR d'application cliente n'est pas une autorisation de fusion, de déploiement ou d'activation de Softory. Les limites de coût chiffrées, la capacité de coupure et la revue indépendante portent sur la révision activée. Pour un point bloqué, maintenir les autres incréments en simulation sans prétendre lever la barrière.

## Reprise
[Journal versionné](../project/progress.md) · [ADR runtime](adr/0001-runtime.md) · [ADR stockage](adr/0002-storage.md) · [ADR isolation](adr/0003-isolation.md).

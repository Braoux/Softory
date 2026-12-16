# Architecture candidate v0.1.0
Proposition déléguée, non adoptée. Base : modèle du domaine PR #5.
## Topologie MVP
Monolithe modulaire pour le plan de contrôle durable, processus d'exécution isolés et passerelle de capacités contrôlée. Interfaces conversation et tableau de bord utilisent la même API et le même état. Les agents sont des exécutants non fiables, jamais des autorités. Le vérificateur utilise une affectation distincte, des entrées versionnées et des droits indépendants.
## Modules
| Module | Responsabilité |
|---|---|
| Gouvernance | Identité, politiques, mandats, révocations |
| Projets | Connecteurs, découverte, jumeau |
| Production | Contrats, planification, tâches, coordination |
| Organisation | Affectations, modèles, évaluations |
| Ressources | Réservations, plafonds, comptabilité |
| Passerelle | Autorisation fraîche, journal des engagements, appels externes |
| Qualité | Critères, preuves, validation indépendante |
| Connaissances | Provenance, accès, rétention |
| Supervision | Arrêt, incidents, reprise, vues |
## Flux
Utilisateur → API → proposition → approbation → ordonnanceur durable → exécutant isolé → passerelle → outil externe. Les preuves remontent vers le module qualité; la publication exige autorisation et révision vérifiée. Aucun accès direct aux secrets, au stockage de contrôle ou aux outils externes depuis un agent.
## Frontières
Le plan de contrôle est protégé contre les agents. Les exécutants sont isolés par mission et affectation selon risque. Le connecteur est un adaptateur, non une autorité. Les sorties de modèles et dépôts sont des données non fiables. Les modules communiquent via contrats explicites; aucune obligation de microservices.
## Choix délégués
Monolithe modulaire plutôt que microservices pour limiter la complexité transactionnelle; processus isolés séparés pour préserver la frontière de confiance. État durable et journal append-only logique, sans imposer event sourcing. Aucun langage, fournisseur ou moteur de stockage sélectionné.
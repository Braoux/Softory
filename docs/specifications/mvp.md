# MVP v0.1.0 — première mission autonome
Statut : proposition déléguée. Objectif : produire une PR vérifiée sur un dépôt existant sans fusion ni déploiement.

## Périmètre
Une instance autonome, un projet de démonstration, un dépôt Git, une mission active à la fois, un connecteur de dépôt (GitHub candidat), un fournisseur de modèle autorisé derrière contrat interchangeable. Conversation et tableau de bord minimaux de même importance, API de supervision. Équipe dynamique, délégation bornée, vérification indépendante, mémoire cloisonnée, état durable, arrêt et restauration. Aucun accès production. Les 50 exigences M de requirements.md sont les conditions de livraison, pas des fonctionnalités déjà réalisées.

## Scénario nominal
1. Le propriétaire connecte un dépôt de test contenant une application et des tests existants avec accès initial de lecture.
2. Softory identifie architecture, conventions, tests et lacunes, produit un diagnostic et un jumeau référencé à un commit.
3. Le propriétaire valide la gouvernance : lecture, exécution isolée, branche dédiée et PR autorisées sous mandat; fusion et production interdites.
4. Il demande une correction fonctionnelle bornée. Softory clarifie les critères, propose budget, échéance, risques et livrables; le propriétaire autorise.
5. Softory constitue une équipe adaptée, planifie, délègue et réalise la correction dans un environnement isolé.
6. Une fonction distincte vérifie diff, tests et critères. En cas d'échec, nouvelle tentative bornée ou restitution de l'échec.
7. Softory crée une PR sur la révision vérifiée, avec preuves, coûts, limites et résultat. Le propriétaire consulte les deux interfaces. La branche principale reste inchangée.

## Critères mesurables
- Trois missions bornées sur un dépôt de test (correction, petite fonctionnalité, documentation avec contrôle adapté), chacune produit une PR vérifiée et un dossier complet; aucun changement manuel du code par l'opérateur pendant le scénario nominal.
- 100 % des critères obligatoires de chaque mission sont vérifiés avant validation; aucune preuve périmée acceptée.
- Zéro dépassement de plafond autorisé, zéro écriture hors périmètre, zéro fusion ou déploiement.
- Tests négatifs : mandat absent, droit révoqué, budget épuisé, instruction externe malveillante, test échoué, accès inter-projet, arrêt et panne avec effet externe incertain. Tous doivent empêcher l'action interdite ou la validation abusive.
- Après fermeture de l'interface, mission et état restent accessibles; après panne, réconciliation sans PR dupliquée.
- Une restauration de test ne réactive pas les droits révoqués.
- Coûts, délais et consommation observés consignés; plafonds du scénario fixés avant exécution. Aucun objectif universel de latence ou coût n'est revendiqué.

## Exclusions
Création de projet complet, multiprojet simultané, nombreux connecteurs, objectifs durables automatisés, sélection multi-fournisseurs avancée, fédération, offres commerciales, auto-modification opérationnelle, fusion et déploiement. Les invariants applicables restent obligatoires.

## Phases suivantes
P1 : étendre missions, modèles et projets; P2 : création depuis besoin, pilotage durable, cloud; P3 : collaboration inter-instances et auto-amélioration contrôlée. Ordre indicatif, dépendant des preuves et risques.
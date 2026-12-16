# Journal de reprise Softory

Ce journal décrit un chantier candidat, pas une autorisation d'exploitation. GitHub fait foi pour les références, résultats de CI et validations humaines. Ne jamais écraser une branche ni déduire une adoption d'un test vert.

## 16 décembre 2026

- **État adopté vérifié :** constitution #3, cahier des charges #4 et 73 exigences (50 M, 23 C) sur main ; #1 et #2 sont fermés. Aucun changement de ces textes.
- **Domaine #5 / #7 :** deux commits sur les transitions, la délégation, la révocation et les preuves ; nouvelle révision `87b2abe` relue indépendamment pour les constats résiduels. Le contrôle est documentaire, pas une preuve d'exécution ni une adoption.
- **Architecture #6 / #8 :** frontières et contrôles détaillés ; modèle de menace et 50 oracles nommés sur `23ba71c`, avec deuxième relecture distincte et corrections de restitution, clôture d'autorité et couverture. Branche empilée resynchronisée sur #5 sans réécriture. La révision après corrections doit à son tour faire l'objet d'une relecture avant adoption.
- **Décisions candidates et backlog #9 :** Node pour un socle sans dépendances, stockage PostgreSQL à éprouver, isolation renforcée non sélectionnée pour opérateur réel. Backlog : #10 socle local → #11 autorité/budget simulés → #12 scénario sur fixture et publication simulée ; pas d'activation, de projet client réel ni de dépense.
- **Contrôles exécutés :** `git diff --cached --check` et `python3 scripts/check_mvp_traceability.py` (50/50, pas de doublon). Aucun test opérationnel, de connecteur réel, d'isolation ni de concurrence persistée.
- **Reprise :** vérifier têtes de #5/#6 et portée de chaque relecture ; développer #10 dans une branche dédiée, sur fixture sans secrets, puis #11. Confirmer contraintes et résultats à chaque incrément. Aucun merge ni déploiement à ce stade. Arrêter seulement la capacité concernée si un contrôle obligatoire ou une adoption manque.

### Premier incrément et suite

- #10 / #13 (`ce6c600`) : socle Node local et CI sans clé ; fixture nominale déterministe et mode réel refusé. Deux tests locaux confirmés par relecture distincte ; exécution GitHub Actions `49913213241` du même commit réussie. Ne démontre pas l'isolation d'un exécuteur.
- #11 : candidat en mémoire, couches d'autorité, réservations, déduplication et réconciliation d'un effet incertain sous autorité distincte de l'exécutant. Les transitions internes ne constituent pas une API exposable. Cinq tests locaux ; stockage transactionnel, clôture concurrente et exécution réelle non vérifiés.
- La suite est priorisée dans #12 (parcours simulé), #14 (persistance et reprise), #15 (isolation et vérification), #16 (interfaces/mémoire), #17 (barrière finale). Dépôt réel et dépenses restent interdits sans leur mandat propre et preuves.

### Démonstrateur et preuve de persistance

- #11 / #18 (`5f33a61`) : 5 tests locaux et CI verte (`49913524358`). Observation financière du double sous identité distincte, sans réutiliser l'autorité de l'exécutant ; aucun accès client.
- #12 / #19 (`43639f0`) : trois scénarios CLI et 9 tests locaux. Reçu synthétique : refus sur révision/autorité invalide, rapprochement en cas d'acquittement perdu, un seul reçu, zéro opération GitHub du démonstrateur. Vérifier la CI et la revue à cette tête via la PR.
- #14 : expérimentation en bac SQLite temporaire, hors code de production. Deux tests locaux passent (deux connexions en concurrence et deux points de panne). Cette preuve ne se transpose pas à PostgreSQL et ne valide pas l'ordre de révocation ni la restauration ; vérifier la CI de l'expérience PostgreSQL séparément.
- Prochaines barrières : preuve d'une génération durable devant le départ, confinement/étanchéité du runner réel, preuve indépendante du scénario réel (#14–#17), puis adoption/autorité opérationnelle. Exercices uniquement avec comptes et données synthétiques tant que ces barrières restent ouvertes.

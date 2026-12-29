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

## 29 décembre 2026 — #14, ordre arrêt/départ (candidat synthétique)

- Base immuable : `21484dae` (#27), pile de PR candidates ; ni #5/#6 ni les incréments de cette pile ne sont adoptés par ce travail.
- Ajout des scénarios `npm run simulate -- --gate-scenario stop-before`, `stop-after-unknown`, `stop-after-observed`. Une intention réservée est refusée et sa borne libérée si l'arrêt précède la déclaration de départ. Après déclaration, l'incertitude bloque la reprise et conserve la borne, y compris si l'arrêt est demandé. L'ancien émetteur est rejeté ; une reprise est modélisée seulement après observation corrélée par un acteur séparé, preuve distincte de fermeture de l'ancien émetteur et autorisation de reprise applicable. Une observation résiduelle ne libère rien dans cette fixture conservatrice.
- Tests : Node 24.24.0, 31 tests locaux via chargement en mémoire des sources (environnement sans écriture), dont 5 sur cette porte ; CLI `--fixture` et trois modes fixes exécutés. Aucun effet extérieur. CI du premier commit `688f1bf` : échec constaté (run `52554588316`). La correction ajoute l'argument d'autorisation manquant dans un test positif et ses cas négatifs ; tous les modules du lot corrigé ont été réexécutés en mémoire (31/31 et quatre entrées CLI). La nouvelle CI doit confirmer le checkout et `npm test`.
- Limites : état monoprocessus, transitions ordonnées, données/provenances/autorités fabriquées. Ce n'est pas une boîte d'envoi durable, une transaction concurrente, un protocole d'arrêt ou une réconciliation externe. Les modules #20 (SQL) et cette fixture ne sont pas encore reliés. Aucun critère complet de #14 n'est validé. Prochaine étape : porter la même sémantique à la frontière transactionnelle #20, établir l'arrêt effectif de l'ancien détenteur sans contournement de l'isolation, puis tester la reprise avec panne réelle.

- Relecture indépendante du 29/12 : une absence constatée avant clôture de l'ancien émetteur ne suffit pas à libérer une réservation. Correction : événement synthétique explicite de fermeture préalable et observation terminale corrélée (absence ou effet appliqué seulement) avant règlement. Deux refus pré-clôture et contrôle de l'absence terminale après clôture ; reprise toujours soumise à autorisation séparée. 31/31 tests en mémoire et quatre entrées CLI rejouées sur ce lot corrigé ; CI distincte et preuve physique de fermeture requises. L'événement de clôture et la finalité sont entièrement fictifs, pas une preuve fournisseur.

# Journal de reprise Softory

Ce journal décrit un chantier candidat, pas une autorisation d'exploitation. GitHub fait foi pour les références, résultats de CI et validations humaines. Ne jamais écraser une branche ni déduire une adoption d'un test vert.

## 16 décembre 2026

- **État adopté vérifié :** constitution #3, cahier des charges #4 et 73 exigences (50 M, 23 C) sur main ; #1 et #2 sont fermés. Aucun changement de ces textes.
- **Domaine #5 / #7 :** deux commits sur les transitions, la délégation, la révocation et les preuves ; nouvelle révision `87b2abe` relue indépendamment pour les constats résiduels. Le contrôle est documentaire, pas une preuve d'exécution ni une adoption.
- **Architecture #6 / #8 :** frontières et contrôles détaillés ; modèle de menace et 50 oracles nommés sur `23ba71c`, avec deuxième relecture distincte et corrections de restitution, clôture d'autorité et couverture. Branche empilée resynchronisée sur #5 sans réécriture. La révision après corrections doit à son tour faire l'objet d'une relecture avant adoption.
- **Décisions candidates et backlog #9 :** Node pour un socle sans dépendances, stockage PostgreSQL à éprouver, isolation renforcée non sélectionnée pour opérateur réel. Backlog : #10 socle local → #11 autorité/budget simulés → #12 scénario sur fixture et publication simulée ; pas d'activation, de projet client réel ni de dépense.
- **Contrôles exécutés :** `git diff --cached --check` et `python3 scripts/check_mvp_traceability.py` (50/50, pas de doublon). Aucun test opérationnel, de connecteur réel, d'isolation ni de concurrence persistée.
- **Reprise :** vérifier têtes de #5/#6 et portée de chaque relecture ; développer #10 dans une branche dédiée, sur fixture sans secrets, puis #11. Confirmer contraintes et résultats à chaque incrément. Aucun merge ni déploiement à ce stade. Arrêter seulement la capacité concernée si un contrôle obligatoire ou une adoption manque.

## 29 décembre 2026 — complément candidat P0 #7/#8

- Base de travail : tête exacte de la PR #6 `a36dec88f06efdc23d9ff9c1aa8b7c141db009bb`, incluant la base domaine #5 ; branche additive destinée à la branche d'architecture, sans modifier main ni les référentiels adoptés.
- #7 : table individuelle des 50 M et des 23 C différées ; concepts, règles/frontières et oracles candidats reliés, validations humaines restantes explicites. #8 : propriétaire principal distinct des associations pour les 50 M existantes ; les identifiants de test et oracles restent inchangés. Contrat de contrôle complété : ordre réserve/annulation, libération non engagée, clôture d'émetteur, finalité externe et restauration en quarantaine.
- Statut : contrôle documentaire structurel du rédacteur, pas une validation indépendante ni exécution des épreuves MVP. Contrôle exécuté en lecture seule : fonctions Python du script compilées et invoquées en mémoire sur les textes exacts de la proposition, 50 lignes de matrice + 73 correspondances ; 6 mutations invalides de matrice et 4 de domaine refusées. Contrôle JS complémentaire : ensembles de modules, 50 identifiants de test et oracles antérieurs conservés à l'identique. Le lancement CLI sur checkout propre et le contrôle de CI restent distincts. La relecture indépendante du SHA publié, les validations applicables et le développement des contrôles restent nécessaires. Aucun merge, clôture de ticket, déploiement, droit opérationnel ou dépense n'est revendiqué.

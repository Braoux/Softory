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

### Vérifications des incréments et limites d'exploitation

| Périmètre | Révision / résultat vérifié | Reste ouvert |
|---|---|---|
| Domaine et architecture | #5 `87b2abe`, #6 `a36dec8` : relectures distinctes ; matrice 50/50 | Pas d'adoption déduite |
| Socle / mission / parcours | #13 `ce6c600`, #18 `5f33a61`, #19 `43639f0` : CI verte et vérifications indépendantes locales 2/5/9 tests | Mandats, connecteurs et ressources opérationnels absents |
| Stockage #14 | #20 `7930e41`, CI `49914391541` : réservation, rollback, deux ordres arrêt/remise simulée et bail périmé ; SQLite 2 tests locaux | Pas de remise réelle, crash machine, restauration ou preuve d'exclusivité d'un émetteur externe |
| Preuve #15 | #21 `87c3561` : 3 tests, pipe à deux processus, relecture distincte et CI verte | Aucune identité de confiance ; confinement du runner non vérifié |
| Supervision #16 | #22 `eb401a9` : 14 tests et CI verte, décision simulée partagée | Pas de persistance ni d'identité réelle, qualifications de mémoire restantes |
| Référence livraison #17 | Expérience Git local : 2 tests, marqueur atomique sous SHA attendu, aucun marqueur après changement de tête | Aucun GitHub client, ni preuve du couplage publication et lecture distante |

Le poste de préparation n'a pas /dev/kvm ; le test Bubblewrap sans privilèges refuse la création du réseau isolé. Ne pas contourner ces restrictions et ne pas activer l'exécuteur. Prochaine tranche possible : qualifier les règles de mémoire et de restauration sur fixtures et préparer les critères d'un bac de démonstration isolé. Les identifiants de services réels, la licence et les droits d'activation restent hors mandat autonome.

### Reprise la plus récente

- #22 `07b36ff` : 20 tests reproduits sur clone propre. La mémoire synthétique lie le contenu et la provenance à une preuve et à la tête de restauration ; même identifiant/révision ne suffit pas. Ne change pas la confiance du stockage réel.
- #20 `856c3f5` ajoute une sauvegarde logique réellement restaurée en quarantaine sur la fixture PostgreSQL. Vérifier la CI et le journal exacts avant de la déclarer validée ; l'expérience ne démontre ni purge physique ni confinement d'un worker client.
- Maintenir les workflows d'expérimentation séparés pour que #21 et #23 n'écrasent pas mutuellement leurs vérifications. Le présent fichier est le journal de reprise de référence ; ne pas le modifier en branches parallèles. Les observations propres au stockage restent dans #20 et le README de l'expérience.

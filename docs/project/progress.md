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

## 29 décembre 2026 — #14, convergence SQL (branche expérimentale #20)

- Base exacte `838afdb` (#20). Le chantier parallèle #30 modélise le même ordre en mémoire ; ni merge de ces piles, ni changement des textes adoptés.
- `storage_contract_fixture` partage maintenant un verrou de portée pour admission, déclaration locale de départ et arrêt. L'arrêt invalide la génération et libère seulement les intentions non déclarées ; les intentions inconnues conservent le montant réservé. Les fonctions de départ et d'arrêt ont des capacités et acteurs distincts de l'admission. Aucun reçu n'est retourné après fermeture de portée.
- Le script réutilise la preuve de chevauchement observable de deux connexions PostgreSQL pour chacun des deux ordres, sur les mêmes tables que l'admission. Deux portées de 60 unités sont préparées : arrêt en premier doit libérer les 60 ; déclaration en premier doit laisser 40 réservées et refuser les 20 restantes. Les attentes sont des oracles, non des résultats observés avant CI.
- Contrôle local : `bash -n` du script corrigé, succès. PostgreSQL absent de l'environnement en lecture seule ; tests SQL réels exclusivement via le workflow isolé `postgres-fixture.yml` à vérifier sur la tête exacte.
- Limites : aucune émission, aucun ancien worker réellement clôturé, aucune preuve d'observation externe terminale, aucun chemin de réconciliation ni reprise ; le marqueur SQL ne garantit pas la remise. Aucune case #14 complète n'est cochée. La prochaine convergence portera sur ordre clôture → preuve terminale → règlement → reprise, avec autorisation indépendante et essais de panne.

## 29 décembre 2026 — #14, fermeture et règlement transactionnels (suite expérimentale #31)

- Base #31 exacte `3e8091c` : CI PostgreSQL `52555379579` et CI standard `52555379646` vertes. Relecture indépendante GO dans la portée locale. Le chevauchement `prepare`/arrêt restait à prouver ; deux ordres supplémentaires sont maintenant ajoutés aux oracles de CI.
- Règlement local après une preuve de clôture synthétique corrélée à la génération active de fermeture, à la portée et à l'émetteur. Une observation terminale indépendante de l'acteur et de l'émetteur, liée à l'intention, au digest, à l'ancienne génération et à la preuve de clôture, peut ventiler la borne réservée vers le coût réel. Sans clôture, un constat positif ou négatif est refusé. Un résultat résiduel, un montant hors borne, une preuve substituée ou une capacité hors périmètre restent refusés.
- Le règlement conserve la portée arrêtée ; deux connexions chevauchantes présentant la même observation ne doivent consommer qu'une fois. Deux oracles : 40→15 dépensées pour effet appliqué ; 40→0 pour absence terminale. Le mécanisme est local, sans changement des fournisseurs, sans autorité effective ni déclenchement de transport.
- `bash -n` réussi ; PostgreSQL non disponible localement, seule la nouvelle CI exacte peut confirmer ces attentes. Aucune case complète de #14 cochée. La prochaine étape est le protocole de reprise autorisée sans anciens droits, puis panne et restauration avec preuves de clôture effectives.

- CI exacte du premier lot #33 (`1df037f`) : PostgreSQL 16 `52556034368` et standard `52556034424` vertes. Les appels concurrents de règlement sont **le même observateur et la même observation**, un doublon, et non deux observateurs distincts. Relecture indépendante : GO strictement local, réserve P2 sur attribution persistante et contrôle de réutilisation inter-intention. Correction ajoute acteur de clôture et acteur d'observation dans les lignes persistées, contrôle de réutilisation d'ID par portée (contrainte unique) et scénario négatif entre deux intentions inconnues. `bash -n` réussi, nouvelle CI exacte attendue. Ces identités et preuves restent synthétiques ; aucune attribution réelle qualifiée.

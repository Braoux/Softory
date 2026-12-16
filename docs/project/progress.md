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

### Contrôle local des propositions combinées

Arbre local `ea782f378cc53a5e111009872a5f3203c9a5b847` : #22 `07b36ff` + #20 `6fadc04` + #21 `87c3561` + #23 `046d07d`. Combinaison sur un arbre temporaire sans écriture sur les branches publiées : 20 tests applicatifs + 3 de preuve + 2 SQLite + 2 Git local = 27 réussis, contrôle de matrice 50/50 et scénario d'acquittement perdu réussi. L'expérience PostgreSQL n'a pas été exécutée dans cette combinaison locale ; CI #20 `49915205389` distincte vérifiée pour le code d'expérience `856c3f5` (rollback, ordres concurrents et sauvegarde restaurée en quarantaine). Le commit suivant, `6fadc04`, ne change que ce journal dans la branche stockage. Ne pas interpréter le contrôle combiné comme une autorisation de fusion.

Prochaine tranche non opérationnelle utile : faire converger la transaction de réservation, le mandat versionné, le registre d'intentions et le décideur de reprise dans un contrat d'adaptateur testable, sans service externe. En parallèle, #15 garde l'exécuteur verrouillé : l'activation réelle exige un bac capable de prouver l'isolation réseau, processus et stockage, une vérification d'identité indépendante et le mandat propre du dépôt de démonstration. Ne pas transformer une expérimentation de CI en autorisation d'exploitation.

### Contrat de stockage et équipe simulée

- #20 `838afdb` : contrat PostgreSQL d'admission à génération courante, contrôle avant restitution d'un reçu, intention et réserve atomiques, incertitude avec réserve conservée. L'exécution `49915834094` a été rouge (assertion observant une écriture dans la même expression SQL) ; la correction sépare écriture et lecture et ajoute deux assertions de solde et unicité. CI `49915993589` réussie, correction relue distinctement. Pas de preuve d'authentification réelle ou de transport.
- #25 / #24 : équipe minimale synthétique, vérification distincte et plafond. Relecture de `37e8927` ; correction de l'entrée non structurée au commit `3d4a6b0`, 23 tests applicatifs locaux, aucun fournisseur de modèle.
- Nouvelle combinaison locale : #25 `37e8927` + #20 `838afdb` + #21 `87c3561` + #23 `4d3bdf3` → arbre `2a1fa2b1088c99ef252de7b5f6645b33ca243fcd`, 30 tests locaux, matrice 50/50 et scénario nominal/échec vérifiables ; PostgreSQL reste exécuté séparément en CI. Ne pas attribuer ce résultat à un futur commit ou à l'intégration sur main.
- Reprise autorisée : relire/observer les CI aux têtes courantes, puis brancher l'admission et le plan dans un chemin uniquement simulé avec preuve de refus et dossier de mission complet. Le premier test d'un exécuteur réel reste bloqué sur l'isolation vérifiable ; ne pas la désactiver ni accéder à un dépôt client.

### Dernier point de reprise de la session

- #25 `72974ab` relie la proposition d'équipe au chemin de mission synthétique. Le scénario `npm run simulate -- --scenario no-verifier` refuse avant découverte/réservation/publication : 0 consommé, 0 réservé et 0 reçu. Les autorisations de test restent définies indépendamment de la proposition. 24 tests applicatifs locaux, vérification à suivre sur la CI et la relecture de cette tête.
- `main` est toujours `1bf538c` ; #5/#6 et les PR de vérification restent ouvertes. Aucun merge, déploiement, accès client ou consommation fournisseur engagé.
- Poste de reprise : tester en CI et en arbre synthétique les branches exactes ; poursuivre la convergence admission/réservation avec le scénario local sans fournisseur. L'adoption, les droits d'exploitation et un bac réel isolé sont indépendants des résultats verts.

Dernière vérification combinée locale : #25 `e178ffc` + #20 `838afdb` + #21 `87c3561` + #23 `850a694` → arbre `43b7ab2c5f03f6b6a71873980243b2cfc0813ac5`. **31 tests locaux** (24 applicatifs, 2 SQLite, 2 Git local, 3 preuve indépendante), matrice 50/50 et scénario sans vérificateur de la CLI réussis. La réservation est lue du plafond de mandat indépendant, jamais du plan ; le diff de révision a été relu. Aucun assemblage publié ni fusion sur main. PostgreSQL est validé séparément dans le run `49915993589`. Le prochain passage peut reprendre le contrôle de consentement synthétique et l'intégration admission/mission ; ne pas tenter d'ouverture de capacité réelle comme raccourci.

### Reprise du 16 décembre à 23 h 15 et demande de test

- #27 `21484da` (ticket #26) : consentement de fixture typé et lié au mandat courant ; 26 tests locaux et CI verte (`49918535804)), relecture distincte sur clone propre. Sans consentement, après refus ou avec une révision obsolète, ni dépense, ni réserve, ni publication. Le prototype ne permet pas de reconnaître un véritable consentement humain.
- #28 `56e74c8` : préflight Linux/WSL sans élévation ou configuration, uniquement deux fichiers synthétiques temporaires. Cloud : démarrage de base possible, puis `status=network-namespace-denied files=untested`. CI standard : la première exécution a signalé `status=missing-prerequisite tool=bwrap` ; ce n'est pas une preuve d'isolation. La révision précédente du script a été relue distinctement ; la correction finale ajoute seulement un statut pour le répertoire temporaire indisponible.
- Attendre la ligne `status=` du WSL/Linux de Jonathan. Ne rien installer et ne pas lever une restriction pour le test. Même succès : démonstration de deux lectures synthétiques et de la création du namespace, pas d'autorisation d'exécuter un dépôt client. Aucune fusion/activation, aucun déploiement.

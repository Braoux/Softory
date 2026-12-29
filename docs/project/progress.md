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

## 29 décembre 2026 — #15 contexte de preuve versionné

- Expérience locale #21, branche préflight #28 : dossier de preuve v2 corrèle le texte fictif à la révision réellement checkoutée, aux commandes producteur et vérificateur, à la version Node, à la plateforme et à l'architecture. Le harnais mesure Git sur checkout propre du répertoire et refuse un contexte incohérent ; le vérificateur recalcule les checks dans un processus distinct.
- Contrôles candidats : quatre tests et pipe réel en CI, refus SHA/runtimes/commandes différents, champ supplémentaire, preuve altérée ou trop grande. Pas de signature, d'identité réelle, de protection d'artefact contre l'auteur, d'isolation positive, d'accès client ou d'activation revendiqués. Le préflight négatif existant reste inchangé.

- Relecture indépendante de la tête initiale ead19dc : GO synthétique, réserve P2 sur les options Node héritées et le rafraîchissement optionnel de l'index Git. Correctif du harnais : refus NODE_OPTIONS/NODE_PATH, neutralisation des chemins/configurations Git d'environnement et GIT_OPTIONAL_LOCKS=0. Deux contre-épreuves de CI vérifient le refus des options héritées avant le pipe. Aucune modification du préflight natif existant.

## 29 décembre 2026 — #15 contre-épreuve Bubblewrap sur runner standard hébergé

- Base #51 exacte `93a380c8038d07866adb0eb4f8fca0582a4f5129`, ancien préflight #28 inchangé et ADR-0003 conservé. Ancien runner GitHub sans Bubblewrap et cloud namespace réseau refusé : aucune preuve positive acquise. Dépôt public vérifié ; nouveau workflow distinct sur runner GitHub-hosted Ubuntu 24.04 jetable et gratuit du dépôt public, sans clé ni donnée client, une tentative, timeout cinq minutes.
- Installer seulement le paquet signé Bubblewrap de la distribution noble via apt système par défaut dans le runner ; enregistrer la version dpkg et bwrap ainsi que la politique apt ; refuser un binaire setuid/setgid. `sudo` seulement pour l'installation du paquet, pas pour l'exécution de la sandbox. Ne rien installer sur poste personnel, ne modifier ni profil AppArmor, sysctl, politique ou privilèges, aucun outil alternatif ou fallback. Le script historique original `experiments/isolation-preflight/linux.sh` est exécuté une fois par un utilisateur ordinaire. Tout statut négatif/indisponibilité doit faire échouer explicitement le workflow, sans répétition ou contournement.
- Contrôle local : YAML et syntaxe Bash des trois blocs réussis, aucune commande apt/sandbox exécutée localement. Le nouveau répertoire documentaire distinct n'arme pas le workflow préflight historique. Résultats à constater sur l'exécution exacte de CI. Même un succès n'est qu'une preuve du préflight synthétique, pas une validation de #15, isolation générale, clôture physique d'émetteur, code client ou exécuteur opérationnel. Si refus : conserver le constat et ne pas relancer ou affaiblir la garde.

- **Résultat réel de l'unique essai :** #54 `cc2c684e953c37fd354db3e571640a1d973ef8c9`, CI dédiée [52562444909](https://github.com/Braoux/Softory/actions/runs/52562444909), job 162632927489. Runner GitHub-hosted Ubuntu 24.04 et utilisateur ordinaire confirmés, installation du paquet signé noble-updates `0.9.0-1ubuntu0.3` (bwrap 0.9.0) réussie. Script original inchangé : `status=baseline-permission-denied network=untested files=untested`, code 3 ; workflow échoué explicitement `evidence=not-demonstrated`. CI ordinaire [52562444611](https://github.com/Braoux/Softory/actions/runs/52562444611) verte, sans rapport avec la preuve négative d'isolation. Relecture indépendante GO **en tant qu'expérience échouée**, pas GO de capacité. #15 c1–c3 restent ouverts. Aucun repli, nouvelle tentative, sonde étendue ou modification de policy ; le constat ne distingue pas la cause noyau/AppArmor exacte et ne qualifie ni réseau ni lectures canaris. Cette note est ajoutée dans une branche documentaire distincte, sans modification ou réarmement du workflow de l'essai.

## 29 décembre 2026 — #15 inventaire d'une frontière différente

- Nouveau job hébergé standard, aucune installation, aucun sudo, aucun changement de politique et aucun réessai de #54. Query du périphérique KVM/API uniquement, sans création de VM ; prérequis noyau/arch gVisor inventoriés sans runtime. Le résultat ne valide pas l'isolation. Comparaison documentaire sourcée, pas de qualification ni budget nouveau.

## 29 décembre 2026 — préparation d'un environnement dédié (#15)

- Décision candidate gVisor sur VM Linux dédiée et autorisée, à partir de #54/#62 et sources officielles : rootless runsc dépend de namespaces utilisateurs, pas de nouvelle tentative sur le poste refusé. Firecracker reste conditionné à un KVM effectivement autorisé. Protocole installation versionnée et canaris deux portées, sans installation effective ni demande de dépense/activation. 

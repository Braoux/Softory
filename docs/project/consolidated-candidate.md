# Dossier consolidé de revue (candidat, non adopté) — 30 décembre 2026

> **Statut courant, 30 décembre 2026 :** le commanditaire a autorisé l'adoption documentaire de [#45](https://github.com/Braoux/Softory/pull/45), fusionnée à `25716e66d1f70e7437208c573f12c5cb2e57bec9`, puis l'intégration distincte inactive de [#80](https://github.com/Braoux/Softory/pull/80), fusionnée à `9687cc0cb25008a223ebeb94a32d74feef9863f4`. La tête finale revue `b68260d036c45d2cda2244f40ba00f8ed8d35c5d` et le commit de fusion #80 contiennent les mêmes 114 blobs. Ce dossier et son titre conservent les textes/snapshots historiques, dont les mentions « candidat », « non adopté », « draft » et les nombres antérieurs : ils décrivent leur état de rédaction et ne contredisent pas la [décision versionnée actuelle](design-adoption.md) et le [journal courant](progress.md). Les sources intégrées n'autorisent ni activation, ni fournisseur, mission réelle, VM, droit ou dépense. Les portes #14/#15/#17 et les 50 N/B restent ouvertes/non qualifiées. Le [README principal](../../README.md) donne les commandes actuelles de simulation sur main.

> **Point de reprise suivant :** le périmètre et les nombres ci-dessous décrivent le snapshot initial #80 `56fba99c2d2fa50f172618507028389148de97a8`. Le lecteur de rapport #78 est ajouté par un incrément séparé, décrit dans le [journal courant](progress.md). Les limites et la non-adoption restent intégralement applicables. Aucun #79 ni usage opérationnel.

Ce dossier rend les sources candidates et les expériences synthétiques déjà relues accessibles dans une seule diff directement contre `main`. Il n'est ni une adoption de la conception #45, ni une activation de Softory, ni une autorisation d'exécution ou de dépenses. **Ne pas fusionner automatiquement.** Les tickets #14, #15, #17 restent ouverts, et les 50 oracles opérationnels restent N/B. La revue de la nouvelle tête et les décisions d'adoption/qualification restent distinctes.

## Usage du candidat consolidé après les incréments #78, #79 et #81

Le journal courant consigne l'intégration distincte #78 (lecteur de rapport VM hors VM), #79 (arrêt/ACK local de confiance) et #81 (présentation synthétique). Le périmètre historique initial ci-dessous reste conservé pour comparaison et provenance. README de `main` intact.

Sur le checkout exact de ce **candidat draft**, Node 24.24.0, les commandes historiques de simulation JSON restent inchangées. Le nouveau point d'entrée local est :

```sh
npm run --silent simulate -- --rapport-fixture
````

Il affiche dans le terminal uniquement un dossier Markdown de quatre exercices indépendants : nominal, refus du mandat, interruption incertaine et cycle de supervision/reprise distinct. Aucun dépôt, projet client, input arbitraire, fichier écrit ou transmis, réseau, processus enfant, fournisseur ou droit nouveau. Les unités de budget et reçus sont fictifs ; le rapport n'est pas une nouvelle exécution ou une vérification indépendante des exercices. Le mode refuse l'ensemble en cas d'absence/incohérence des prédicats projetés (sans valider le schéma complet). Le texte peut être copié par l'utilisateur, pas publié automatiquement. Cette présentation ne remplace ni le rapport VM ni la démonstration réelle #17, ne coche aucun critère et ne donne aucun droit de mise en service. Les validations de conception #45, #14/#15/#17 et les portes opérationnelles restent distinctes et ouvertes.

## Source PostgreSQL d'arrêt de confiance — preuve historique #83

La tête revue [#83](https://github.com/Braoux/Softory/pull/83) `8318cd58d61411843b2036675a22d60a13715596` contient quatre fichiers d'expérience locaux ajoutés exactement à ce candidat, liés au fournisseur AF_UNIX #79 sans le modifier. Sa [CI dédiée historique 52775968058](https://github.com/Braoux/Softory/actions/runs/52775968058) a observé 15/15 méthodes, dont cinq mocks de nettoyage, arrêt serveur puis PASS ; les dix sous-cas de mutation intersession ne sont pas dix méthodes supplémentaires. Le rollback de PostgreSQL après UPDATE est réel ; l'autre coupure après vrai COMMIT est une perte simulée du retour applicatif avant STOP, pas une perte réseau PostgreSQL. L'invariant de réserve et le règlement restent fictifs, contexte de processus de confiance locaux. Aucun crash matériel, restauration du nouveau registre, environnement hostile, fournisseur externe, autorité/fencing réel ou VM qualifié.

Le workflow dédié particularisé de #83 reste exclu, comme les cinq workflows historiques #68 et les anciens workflows d'isolation. La CI #80 ne lance pas cette expérience. Pour examiner une reproduction distincte uniquement dans un bac Linux privé jetable explicitement autorisé, PostgreSQL 16 préinstallé, utilisateur ordinaire, socket Unix et aucune ouverture TCP, voir les [conditions/reproduction](../../experiments/pg-stop-recovery-fixture/README.md). Ne jamais exécuter sur un cluster existant, hôte personnel/production ou VM non autorisée ; aucune relance automatique ou nouvelle preuve revendiquée.

Après la publication de la base candidate historique, main a évolué de `8773d67309253a3b4b3db6cd9230077bc5e09a80` à `92e5fd834c171e7eb91dc7dcdb27d00a73df93b6` (#82), changement README uniquement. La branche candidate garde les neuf blobs de son ancêtre commun ; aucune modification README dans sa diff additive. Le changement de main reste distinct et n'est pas annulé, ni fusionné ici. Les deux CI ordinaires utilisent le contexte de PR, sans adopter cette branche ou requalifier son ancien README.

## Source de restauration PostgreSQL de confiance — preuve historique #84

Les quatre fichiers de [#84](https://github.com/Braoux/Softory/pull/84) `ecc23a4d7d250fe56eb2fbb6425d5d5398fc3387` sont conservés à l'identique et réemploient #79/#83 intacts. Le premier essai [52776840478](https://github.com/Braoux/Softory/actions/runs/52776840478) a refusé la configuration (préfixe de rôle PostgreSQL réservé `pg_`), zéro test et serveur arrêté. Après correction du seul nom de rôle et revue indépendante, [CI dédiée 52776958877](https://github.com/Braoux/Softory/actions/runs/52776958877) : pg_dump/pg_restore réels, 7/7 méthodes, arrêt puis PASS. CI ordinaire 52776958900 distincte. Aucune relance de ce workflow dans #80.

La restauration de la fixture #83 dans une autre base du même cluster de confiance vérifie la provenance et l'époque hors dump, interdit l'accès worker, impose une quarantaine CAS avec réserve fictive40 et grants révoqués. Aucune réémission ou reprise, aucune libération de la réserve ; le fournisseur original courant n'est observé que séparément. La « restauration du nouveau registre non démontrée » dans la preuve #83 historique décrit la portée de #83 seul ; #84 apporte cette nouvelle observation locale sans lever les autres limites. Pas de crash matériel, restauration du custodian, preuve signée, adversaire OS/DB, accès externe/de production, autorité réelle, VM ou réautorisation. #14c3 demeure ouvert.

Pour une éventuelle reproduction manuelle distinctement autorisée uniquement dans un bac Linux privé jetable PostgreSQL16 préinstallé non-root, voir les [conditions exactes](../../experiments/pg-stop-restore-fixture/README.md). Garde d'identité/arrêt/nettoyage #83 inchangée, socket privé sans TCP, aucune installation. Ne pas exécuter sur un cluster existant, hôte personnel/production ou VM non autorisée. Workflow particulier #84 exclu, aucune nouvelle preuve de restauration du candidat intégré ni exécution automatique.

## Provenance et frontière exacte

| Entrée | SHA source | Sélection |
|---|---|---|
| main | `8773d67309253a3b4b3db6cd9230077bc5e09a80` | Les neuf blobs existants et leurs modes sont intacts, README compris. |
| #45 | `ef097def12f3075dcc5bef354c14bc99dd4527bf` | Les 15 fichiers domaine/architecture et le checker de traceabilité sont déjà identiques en blob et mode dans #68. La section #7/#8 de son journal se retrouve intégralement dans #68. #45 demeure une décision d'adoption distincte. |
| #68 | `d2f65498a471365610d89c9fe23f1183569102ad` | 73 nouveaux chemins retenus (sur 78), dont simulation, tests, expériences SQL/ACK/Git, journal, registre et contrôles ordinaires. Blob/mode exacts sauf les trois adaptations explicites ci-dessous. |
| #76 | `34397d8561dc078f342e8d1329d4daabd8334461` | Seulement les douze fichiers `experiments/dedicated-vm/**` et le workflow mock `.github/workflows/dedicated-vm-preparation.yml`, 13 blobs/modes exacts. Aucun autre fichier de sa branche historique, ni variante antérieure de conception. |

Les cinq workflows dédiés de #68 ne sont **pas** incorporés : `client-crash-fixture.yml`, `local-ack-fixture.yml`, `postgres-fixture.yml`, `separated-evidence.yml`, `separated-git-evidence.yml`. Aucun ancien workflow ni source de sonde de #28/#54/#62/#70/#71 n'est importé ou réarmé. Le SQL/outbox, les tests locaux ACK et Git, et les scripts d'artefact restent des sources candidates examinables ; ils ne prouvent pas un nouveau résultat SQL, interjobs ou de séparation administrative.

Les trois adaptations des chemins #68 sont exclusivement :
- `.github/workflows/checks.yml` : bloc #68 intact, ajout exact de l'unittest invité hors VM de #76 (aucune invocation OCI) ;
- `docs/project/experiment-integration.md` : préface de périmètre actuel, récit historique #68 inchangé ;
- `docs/project/progress.md` : ajout de ce point de reprise, historique #68 intact.

Ce dossier documentaire supplémentaire porte la provenance ; le registre de qualification et ses oracles/classifications sont inchangés. Le kit VM garde son manifeste SHA256SUMS original, le README hôte et les scripts exacts. Les incréments #14 arrêt/acquittement et validateur de rapport VM en cours restent indépendants et **non incorporés**. Une convergence ultérieure exige leurs têtes exactes, revues et tests propres.

## Vérification autorisée de ce seul candidat

Les contrôles ordinaires de #68 (tests Node, point d'entrée de simulation `npm run simulate -- --fixture`, matrice 50/73, registre 50 N/B, preuves synthétiques deux processus, unittest locales AF_UNIX/crash/Git sans remote) restent inchangés. Le nouveau contrôle invité est unitaire hors VM. Le workflow #76 séparé utilise uniquement des mocks PowerShell sur Windows hébergé et une vérification Bash de syntaxe sur Ubuntu hébergé, avec `contents: read`, checkout épinglé, credentials non persistés et délais bornés. Aucun vrai hôte, VM, bootstrap, qualification OCI, script PostgreSQL ou transfert d'artefact historique n'est lancé par ces contrôles. Même une CI ordinaire verte n'établit aucune nouvelle capacité réelle.

Ne pas mettre en service, exécuter de mission externe, créer de PR client, lancer la VM ou ouvrir un accès sur la base de cette consolidation. La qualification de la frontière, la preuve de clôture effective de l'émetteur, l'autorité/finalité et la démonstration de bout en bout restent des portes indépendantes. Les résultats d'anciennes têtes ne sont pas ceux de cette tête.

## Historique dédié séparé (extrait de journal #76 exact)

Extrait historique du [journal de la tête #76](https://github.com/Braoux/Softory/blob/34397d8561dc078f342e8d1329d4daabd8334461/docs/project/progress.md), depuis sa section propre d'inventaire de frontière jusqu'à la fin. Les indications d'actions de cette archive sont datées, descriptives et ne constituent pas une instruction d'exécution présente. Les refus d'isolation sont conservés sans nouvelle tentative.

## 29 décembre 2026 — #15 inventaire d'une frontière différente

- Nouveau job hébergé standard, aucune installation, aucun sudo, aucun changement de politique et aucun réessai de #54. Query du périphérique KVM/API uniquement, sans création de VM ; prérequis noyau/arch gVisor inventoriés sans runtime. Le résultat ne valide pas l'isolation. Comparaison documentaire sourcée, pas de qualification ni budget nouveau.

## 29 décembre 2026 — préparation d'un environnement dédié (#15)

- Décision candidate gVisor sur VM Linux dédiée et autorisée, à partir de #54/#62 et sources officielles : rootless runsc dépend de namespaces utilisateurs, pas de nouvelle tentative sur le poste refusé. Firecracker reste conditionné à un KVM effectivement autorisé. Protocole installation versionnée et canaris deux portées, sans installation effective ni demande de dépense/activation. 

## 29 décembre 2026 — #15 contre-épreuve OCI gVisor systrap distincte

- Base #67 exacte `ad8886253a8cd6ba5c3b8393e23709ab2afac8c9`, ADR-0003 conservé. Les refus #54 Bubblewrap et #62 KVM restent inchangés ; aucune relance de ces workflows. Autorisation bornée : runner standard GitHub-hosted Ubuntu 24.04 jetable du dépôt public, une tentative, timeout sept minutes, permissions dépôt lecture et checkout sans credentials persistants.
- Runtime officiel gVisor `release-20261229.0` x86_64 : asset exact 65 941 532 octets, SHA256 f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a vérifié par API officielle puis vérifié avant extraction dans le runner. Installation privée éphémère, aucun daemon Docker/registry. Mode OCI direct documenté, administration normale sudo du runtime seulement, workload non privilégié UID/GID65534, caps vides, noNewPrivileges, rootfs RO, systrap/network=none/directfs=false explicites. Aucun changement de policy, namespace, AppArmor, sysctl, droits, mode privilégié de workload ou fallback ; démarrage/prérequis refusé = arrêt/constat négatif.
- Deux portées scratch avec canaris synthétiques, accès autorisé propre et refus autre portée/hôte, RO testé sur fichier/dossier normalement DAC writable (EROFS), processus tiers et listener loopback hôte de fixture inaccessible. Contrôleur hôte vérifie `runsc state` et spec OCI exacts, limite configurée mémoire/CPU/PID et fin bornée du seul processus de fixture. Aucun secret réel, appel Internet depuis sandbox, mount hôte ou exécution de code client. Le téléchargement est limité à l'asset officiel côté hôte.
- AST Python, syntaxe Bash/C et YAML contrôlées localement, sans téléchargement ni exécution de sandbox. Seule CI exacte établira les résultats ; même positive, preuve limitée à deux canaris et deux processus de confiance, pas isolation production, plafond hostile effectif, fermeture universelle ou authentification. Aucun critère complet #15/#17 acquis. Ne pas réessayer ni affaiblir en cas de refus.

## 29 décembre 2026 — #15 résultat #70 et correction d'introspection OCI

## Résultat précédent et correction de diagnostic isolée

#70 tête `43af37b26c783a5f6f1512583071d5cbaf58abd8`, CI [52568370928](https://github.com/Braoux/Softory/actions/runs/52568370928/job/162653583296) : Ubuntu24.04, digest vérifié, runsc release-20261229.0, spec 1.2.1 ; garde préalable de présence du drapeau sur `--help` non démontrée, `status=runtime-flag-or-version-unavailable evidence=not-demonstrated`, code 2 et workflow FAILURE. Aucune charge OCI n'a démarré ; aucun refus de politique de démarrage n'a été observé. CI ordinaire [52568370774](https://github.com/Braoux/Softory/actions/runs/52568370774) SUCCESS, sans preuve runtime.

La [CLI du tag exact](https://raw.githubusercontent.com/gvisor/gvisor/release-20261229.0/runsc/cli/cli.go) enregistre `FlagsCommand` et appelle `flag.Parse()` avant le retour de version ; `--help` appelle l'aide abrégée, tandis que le [module subcommands épinglé par go.mod](https://raw.githubusercontent.com/google/subcommands/636abe8753b8/subcommands.go) décrit toutes les options globales via `flags` / `PrintDefaults`. Le [tag config exact](https://raw.githubusercontent.com/gvisor/gvisor/release-20261229.0/runsc/config/flags.go) enregistre directfs, platform, network. Correction distincte et unique : exiger les trois drapeaux dans `runsc flags` et acceptation effective du parseur pour `--platform=systrap --network=none --directfs=false --version`, sortie identique à la version épinglée. Les mêmes drapeaux restent obligatoires pour toute commande OCI. Ce correctif d'introspection ne supprime aucune protection et ne rejoue pas le workflow #70. Toute absence/refus ultérieur reste terminal, sans repli. Aucun effet runtime qualifié avant preuve CI.


### Résultat réel : garde CLI corrigée, preuve d'isolation non démontrée
CI dédiée [52568787988](https://github.com/Braoux/Softory/actions/runs/52568787988/job/162655047507), tête `295057d0206e7342d6b5e337f2e1e4294d542b01`, merge d'essai `4892d9a4d09b347d7384cbb2feeb16d9f357d59d` dans #70 `43af37b26c783a5f6f1512583071d5cbaf58abd8`. Runner Ubuntu24.04 x86_64, kernel 7.0.0-1020-azure, digest/version exacts, `exact-flags-parsed=platform:systrap,network:none,directfs:false` et `host-listener-control=passed`. La première invocation OCI a été engagée ; la lecture du log de contrôle scope-a a été refusée par le système (`grep/cat: Permission denied`) puis exit1 du workflow. Aucun état de sandbox ni résultat du guest n'a été observé ; le démarrage effectif et la cause exacte ne sont donc pas établis. La portée b, canaris, RO, confinement réseau, limite et coupure restent non démontrés. Échec terminal : aucune relance, modification de permissions, lecture privilégiée du log, politique, migration de runtime ou fallback. CI ordinaire distincte [52568787828](https://github.com/Braoux/Softory/actions/runs/52568787828) SUCCESS, sans preuve runtime. #15 c1–c3 restent ouverts, aucune activation.

**Hypothèse de diagnostic (analyse source, non qualification).** [Source officielle du tag exact runsc/sandbox/sandbox.go](https://raw.githubusercontent.com/gvisor/gvisor/release-20261229.0/runsc/sandbox/sandbox.go) lignes 1674–1694 : stdout/stderr sont transmis à configureStdios ; lignes 3295–3327, ce dernier peut explicitement changer leur propriétaire par file.Chown(s.UID,s.GID). Notre redirection est un fichier régulier sous umask077 : un changement de propriétaire expliquerait la perte de lecture de l'hôte. Ce mécanisme documenté rend la cause plausible, mais la propriété réellement changée, le résultat de la charge et toute permission sous-jacente restent inconnus. Une future expérience séparément autorisée pourrait utiliser une pipe collectée par un processus hôte et un fichier de rapport distinct jamais donné au runtime ; aucune lecture sudo, aucun chmod/chown, aucune modification de politique ni troisième essai n'ont été faits. Capacité et qualification : HOLD.


## 29/12 — qualification proposée en VM dédiée (#15, candidat)

Kit invité séparé `experiments/dedicated-vm/guest/` : gate Ubuntu24.04/x86_64/virtualisation reconnue, marqueur et runtime root-owned épinglés, comparaison après extraction, profil OCI inchangé, pipe collectée et bornée au lieu de fichier donné au runtime ; deux fixtures et contrôles de clôture limités. Aucun lancement VM ou charge native, aucun mécanisme de production, politique modifiée, réarmement #70/#71 ni accès personnel. Tests de contrat hors VM à constater en CI. Les effets et limites de #71/#72 sont conservés sans changement.

Correction de revue avant remise : sources transférées vérifiées puis installées root-owned sous kit/ (commande explicite depuis /opt), relecture exacte du config OCI juste avant chaque appel d'administration, environnement de contrôle unique et de confiance, aucun hôte hostile qualifié ; toute erreur de nettoyage ou coupure indéterminée refuse et exige la mise en quarantaine/disposition de la VM sans relance/contournement.


### 29/12 — kit hôte et invité intégrés, préparation validée sur tests hors VM

Le porteur du projet a choisi la préparation d'une VM Linux dédiée jetable ; pas de dépense ni d'accès implicite à un hôte personnel. #74 exact `977210a3e255a20639d5d290c42d3ccbee86b941` : 6 tests unitaires/pipe hors VM [CI 52573915427](https://github.com/Braoux/Softory/actions/runs/52573915427), revue distincte GO source. #75 exact `04134d8a934d06aa9ea72cda780265093a299569` : 9 groupes PowerShell mockés Windows et vérification de syntaxe Bash [CI 52574600080](https://github.com/Braoux/Softory/actions/runs/52574600080), CI ordinaire [52574600396](https://github.com/Braoux/Softory/actions/runs/52574600396), revue distincte GO source. Les deux ensembles sont intégrés sans réarmer #71. Le manifeste SHA256SUMS fixe les 11 fichiers du kit. Contrôle seul par défaut, création et qualification séparées, aucun montage hôte, port publié ou changement de politique ; Ubuntu 24.04, 4 CPU/6 Gio/24 Gio demandés. La VM n'a pas été créée, les packages/runtime n'ont pas été exécutés et l'isolation effective reste non démontrée. Prochaine action indispensable : l'opérateur autorisé exécute la procédure sur sa VM fraîche puis fournit le résultat JSON et le code de sortie. Aucun accès à un projet réel ni reprise automatique. #15 c1–3 et #17 restent ouverts.

# Softory

**Une usine logicielle autonome qui transforme un objectif autorisé en résultat logiciel vérifiable.**

Softory est un projet d'organisation logicielle adaptative et multi-agents. Il vise à composer une équipe adaptée à chaque mission, planifier, déléguer, réaliser, vérifier indépendamment et livrer une pull request documentée, sans imposer d'architecture au projet client.

L'autonomie reste subordonnée au mandat humain : les permissions, le budget, la portée, la révocation, l'isolation et les preuves de qualité ne sont pas négociables.

## Objectif du MVP

Sur un dépôt existant et autorisé, Softory devra :

1. Découvrir le projet et ses conventions, clarifier l’objectif et les critères.
2. Présenter un mandat, des risques, un budget et des limites explicites.
3. Constituer une équipe, exécuter des travaux isolés et vérifier les résultats indépendamment.
4. Produire une PR avec preuves, coûts, limites et résultat, **sans fusion ni déploiement**.
5. Conserver un état durable, permettre la supervision, l’arrêt, la révocation et la reprise.

La conversation, le tableau de bord et l'API sont des interfaces prévues sur le même état. Le MVP ne fournit pas encore ces capacités en production.

## État du projet — 30 décembre 2026

**Softory est en développement, sans mise en service.** La branche principale contient les fondations, le dossier de conception #45 adopté et les sources de simulation, fixtures et expériences locales #80 intégrées sans activation. Les résultats synthétiques et expérimentaux ne constituent pas une validation opérationnelle.

| Chantier | État vérifié | Suivi |
| --- | --- | --- |
| Constitution et cahier des charges v0.1.0 | Adoptés et fusionnés : 54 décisions, 73 exigences dont 50 obligatoires MVP | [#3](https://github.com/Braoux/Softory/pull/3), [#4](https://github.com/Braoux/Softory/pull/4) |
| Modèle du domaine et architecture | Dossier #45 relu, adopté et fusionné ; 73 exigences tracées, 50 responsables principaux. Adoption documentaire, pas d'activation | [#5](https://github.com/Braoux/Softory/pull/5), [#6](https://github.com/Braoux/Softory/pull/6), [#32](https://github.com/Braoux/Softory/pull/32), [#35](https://github.com/Braoux/Softory/pull/35), [#45](https://github.com/Braoux/Softory/pull/45) |
| Socle JavaScript, autorité, budget et livraison | Démonstrateurs locaux sur données fictives ; contrat mission versionné, consentement et six scénarios intégrés de récupération en quarantaine | [#13](https://github.com/Braoux/Softory/pull/13), [#18](https://github.com/Braoux/Softory/pull/18), [#19](https://github.com/Braoux/Softory/pull/19), [#44](https://github.com/Braoux/Softory/pull/44), [#50](https://github.com/Braoux/Softory/pull/50) |
| Persistance et vérification | Expériences transactionnelles SQLite/PostgreSQL, preuve distincte et Git local fictif ; pas de stockage de production ni d'isolation qualifiée | [#20](https://github.com/Braoux/Softory/pull/20), [#21](https://github.com/Braoux/Softory/pull/21), [#23](https://github.com/Braoux/Softory/pull/23) |
| Supervision, équipe et consentement | Modèles synthétiques : hôte partagé, reconnexion, contrôle d'arrêt/reprise, mémoire qualifiée et équipe/consentement bornés | [#22](https://github.com/Braoux/Softory/pull/22), [#25](https://github.com/Braoux/Softory/pull/25), [#27](https://github.com/Braoux/Softory/pull/27), [#49](https://github.com/Braoux/Softory/pull/49), [#52](https://github.com/Braoux/Softory/pull/52), [#55](https://github.com/Braoux/Softory/pull/55) |
| Arrêt, révocation et reprise | Fixture arrêt/départ/observation terminale ; expériences PostgreSQL 16 avec deux transactions concurrentes ; coupure réelle de backends/clients de fixture, outbox, ACK local et restauration d'un dump en quarantaine ; perte d'ACK d'arrêt et règlement lié à une observation de clôture exacte, registre client PostgreSQL local puis restauration réelle en quarantaine de fixture ; clôture hostile et effets fournisseurs réels non prouvés | [#30](https://github.com/Braoux/Softory/pull/30), [#31](https://github.com/Braoux/Softory/pull/31), [#33](https://github.com/Braoux/Softory/pull/33), [#36](https://github.com/Braoux/Softory/pull/36), [#39](https://github.com/Braoux/Softory/pull/39), [#61](https://github.com/Braoux/Softory/pull/61), [#63](https://github.com/Braoux/Softory/pull/63), [#66](https://github.com/Braoux/Softory/pull/66), [#79](https://github.com/Braoux/Softory/pull/79), [#83](https://github.com/Braoux/Softory/pull/83), [#84](https://github.com/Braoux/Softory/pull/84) |
| Diagnostic et enveloppes sœurs | Diagnostic incomplet bloquant, comptabilité synthétique 100/40/15 sur deux enfants, restauration de publication sur deux portées ; récupération du registre mission/budget simulée, aucune réactivation automatique | [#37](https://github.com/Braoux/Softory/pull/37), [#38](https://github.com/Braoux/Softory/pull/38), [#42](https://github.com/Braoux/Softory/pull/42), [#43](https://github.com/Braoux/Softory/pull/43), [#46](https://github.com/Braoux/Softory/pull/46) |
| Exécution isolée | Préflights négatifs ou non concluants : poste cloud, Bubblewrap et KVM sur GitHub ; gVisor OCI flags reconnus mais journal inaccessible, résultat de démarrage indéterminé ; kit VM dédiée et lecture stricte de rapport non vérifié, aucun essai réel | [#28](https://github.com/Braoux/Softory/pull/28), [#15](https://github.com/Braoux/Softory/issues/15), [#51](https://github.com/Braoux/Softory/pull/51), [#54](https://github.com/Braoux/Softory/pull/54), [#62](https://github.com/Braoux/Softory/pull/62), [#67](https://github.com/Braoux/Softory/pull/67), [#70](https://github.com/Braoux/Softory/pull/70), [#71](https://github.com/Braoux/Softory/pull/71), [#76](https://github.com/Braoux/Softory/pull/76), [#78](https://github.com/Braoux/Softory/pull/78) |
| Présentation et gate de livraison | Rapport local de quatre exercices synthétiques, distinct d'une preuve indépendante ou d'une vraie mission ; aucune PR client, aucun effet réel | [#17](https://github.com/Braoux/Softory/issues/17), [#81](https://github.com/Braoux/Softory/pull/81) |

Les références ci-dessus identifient les travaux et preuves historiques ; #45 et #80 sont désormais fusionnées. Les PR sources historiques ne sont pas assimilées à des fusions individuelles. Les tickets [#7](https://github.com/Braoux/Softory/issues/7), [#8](https://github.com/Braoux/Softory/issues/8), [#9](https://github.com/Braoux/Softory/issues/9), [#10](https://github.com/Braoux/Softory/issues/10), [#24](https://github.com/Braoux/Softory/issues/24), [#26](https://github.com/Braoux/Softory/issues/26), [#11](https://github.com/Braoux/Softory/issues/11), [#12](https://github.com/Braoux/Softory/issues/12) et [#16](https://github.com/Braoux/Softory/issues/16) sont clôturés sur preuves dans leur périmètre documentaire ou synthétique, sans intégration automatique des branches. Trois tickets restent ouverts : #14 (1/3), #15 (0/3) et #17 (1/3). Le [registre #56](https://github.com/Braoux/Softory/pull/56), actualisé dans le candidat historique #68 et intégré avec #80, distingue 50/50 oracles, observations limitées et états opérationnels tous non exécutés ou bloqués (50 N/B : 16 N, 34 B). Le [run d'isolation #54](https://github.com/Braoux/Softory/actions/runs/52562444909) est en échec explicite (`baseline-permission-denied`, réseau et fichiers non testés). Le [run gVisor #71](https://github.com/Braoux/Softory/actions/runs/52568787988) échoue après reconnaissance exacte des options et contrôle du listener hôte, sur accès au journal de scope refusé ; démarrage OCI sous-jacent indéterminé. Aucun résultat de charge, deuxième scope ou coupure n'est démontré. Aucune protection affaiblie. La CI ordinaire verte n'est pas une preuve d'isolation. Aucun dépôt client, fournisseur de modèle, clé, dépense ou effet externe de mission n'est activé par ces démonstrateurs.

**Décisions et intégration du 30 décembre :** le commanditaire a autorisé l'adoption documentaire de [#45](https://github.com/Braoux/Softory/pull/45), fusionnée dans `main` à `25716e66d1f70e7437208c573f12c5cb2e57bec9`, puis l'intégration distincte de [#80](https://github.com/Braoux/Softory/pull/80) **sans activation**, fusionnée à `9687cc0cb25008a223ebeb94a32d74feef9863f4`. La [trace d'adoption](docs/project/design-adoption.md) fixe le périmètre : aucun droit réel, aucun lancement VM/OCI, accès client, budget/dépense, déploiement ou mise en service. La tête finale revue `b68260d036c45d2cda2244f40ba00f8ed8d35c5d` et le commit de fusion #80 ont les mêmes 114 blobs. [CI ordinaire de revue](https://github.com/Braoux/Softory/actions/runs/52785423263) et [CI mock VM](https://github.com/Braoux/Softory/actions/runs/52785423140) vertes ; [CI ordinaire après fusion sur main](https://github.com/Braoux/Softory/actions/runs/52785726921) verte. Le dossier intégré rassemble les sources de conception et de simulation #68, le kit #76, le lecteur de rapport #78, la fixture arrêt/ACK #79, le rapport synthétique #81 et les sources PostgreSQL #83/#84. Deux workflows seulement : vérifications ordinaires et préparation VM mockée. Les cinq workflows dédiés historiques #68 (dont PostgreSQL), les workflows dédiés #83/#84, les anciens workflows/sondes d'isolation et les transferts historiques restent exclus, sans réarmement ni nouvelle exécution PostgreSQL dans main. Les preuves antérieures conservent leurs révisions et limites. [Dossier consolidé historique](docs/project/consolidated-candidate.md) et [journal courant](docs/project/progress.md).

## Bac Linux dédié d'isolation (kit intégré, non exécuté)

Le porteur du projet a choisi une VM de qualification dédiée et jetable après les préflights non concluants. Le [kit complet #76](https://github.com/Braoux/Softory/pull/76) à la révision `34397d8561dc078f342e8d1329d4daabd8334461` combine préparation Windows via Multipass et diagnostic Linux séparé. Il contient un manifeste SHA256 des fichiers, un contrôle seul par défaut, une préparation explicite Ubuntu 24.04 (4 vCPU, 6 Gio, 24 Gio demandés, sans montage hôte ni port publié) et un diagnostic gVisor synthétique. Les six tests Linux hors VM, neuf groupes de mocks Windows et la syntaxe Bash ont réussi ; [CI intégrée standard](https://github.com/Braoux/Softory/actions/runs/52574771701) et [CI intégrée mock](https://github.com/Braoux/Softory/actions/runs/52574772043) vertes. Les deux sources ont été relues distinctement. Aucun lancement VM ou charge native, aucun effet client, aucun changement de politique globale et aucune dépense. Les trois critères #15 restent ouverts.

La procédure à jour du kit intégré est dans le [guide du kit](https://github.com/Braoux/Softory/blob/9687cc0cb25008a223ebeb94a32d74feef9863f4/experiments/dedicated-vm/HOST-README.md) (manifeste de 14 fichiers). L'opérateur autorisé utilise cette révision complète et vérifie le manifeste ; la préparation sur une VM neuve dédiée et le diagnostic restent deux actions distinctes, à exécuter uniquement selon les autorisations applicables. Le JSON et le code de sortie doivent être communiqués en privé pour examen indépendant.

Le [lecteur hors VM #78](https://github.com/Braoux/Softory/pull/78), intégré à main, contrôle strictement la forme et la cohérence du rapport remis : deux lignes bornées JSON + code de sortie. Même une déclaration positive exacte reste non vérifiée (code 4, aucun code de succès 0) ; aucune provenance, autorité, observation de VM ou preuve indépendante n'en découle. [Guide du rapport](https://github.com/Braoux/Softory/blob/9687cc0cb25008a223ebeb94a32d74feef9863f4/experiments/dedicated-vm/REPORT-README.md). Six groupes de tests synthétiques du lecteur, CI Linux/Windows hors VM vertes. Aucun rapport réel de VM n'est disponible ; il reste attendu. Aucun mode réel n'est activé, même après un résultat de fixture favorable. L'intégration de ces sources ne vaut ni exécution du kit ni qualification de l'isolation.

## Essayer la simulation locale (branche principale)

Prérequis : Git et Node.js **24.24.0**. Python 3 sert aux contrôles documentaires et aux fixtures locales facultatives. Aucun compte de fournisseur ou secret nécessaire. La simulation locale est désormais disponible directement sur main, sur des données exclusivement fictives :

```sh
git clone https://github.com/Braoux/Softory.git
cd Softory
npm test
npm run --silent simulate -- --rapport-fixture
```

Pour reproduire exactement la révision intégrée et contrôlée du 30 décembre, avant de lancer ces commandes : `git checkout --detach 9687cc0cb25008a223ebeb94a32d74feef9863f4`. Les preuves historiques de #68 (70 tests de simulation, 4 tests de preuve contextuelle, 9 tests Python et expérience PostgreSQL) restent séparées.

Autres exercices de simulation et contrôles documentaires :

```sh
npm run simulate -- --fixture
npm run simulate -- --scenario nominal
npm run simulate -- --scenario no-consent
python3 scripts/check_mvp_traceability.py
python3 scripts/check_qualification_ledger.py
```

Le mode [rapport #81](https://github.com/Braoux/Softory/pull/81) réexécute quatre exercices synthétiques distincts et projette leur résultat en Markdown sur stdout : nominal, refus sans publication, réserve incertaine et cycle de supervision/reprise séparé. Il ne s'agit ni d'un historique unique, ni d'une preuve indépendante, ni du rapport de qualification VM, ni d'une mission exécutée. Le véritable point d'entrée est vérifié sous Node.js 24.24.0 : deux exécutions locales sur les fichiers exacts des sources intégrées ont produit le même SHA256 de stdout `92c6eb198e594a4f55c036d5cca14ac253cc54603534115658d6b5875fc3445d`, et la CI ordinaire sur main contrôle le CLI. Aucun fichier, réseau, processus enfant ou droit ajouté par ce mode.

Les expériences de preuve contextuelle, Git local, perte d’ACK, coupure du client et récupération de la clôture sont aussi présentes sur main. Pour reproduire les tests locaux Python et la preuve sur Linux/Bash (fixtures temporaires uniquement, aucun accès à un dépôt existant ou service externe) :

```sh
bash experiments/independent-evidence/run.sh
python3 -B -m unittest discover -s experiments/local-ack-fixture -v
python3 -B -m unittest discover -s experiments/client-crash-fixture -v
python3 -B -m unittest discover -s experiments/stop-recovery-fixture -v
python3 -B -m unittest discover -s experiments/git-artifact-evidence -v
```

La fixture #79 a 15 cas vérifiés en CI ordinaire : sockets Unix privés, SQLite et processus enfants jetables de confiance, coupures avant/après commit d'arrêt et règlement lié à un constat distinct de clôture exact, sans renvoi de STOP. Elle ne prouve ni autorité administrative indépendante, ni processus hostile, ni arrêt d'un fournisseur externe, ni isolation réelle. Deux nouvelles preuves historiques, intégrées sous forme de sources exactes via #80, sans les réexécuter sur main :

- [#83](https://github.com/Braoux/Softory/pull/83), tête `8318cd58d61411843b2036675a22d60a13715596` : registre client PostgreSQL 16 et fournisseur AF_UNIX #79 intacts, [CI dédiée](https://github.com/Braoux/Softory/actions/runs/52775968058) **15/15 méthodes (10 PostgreSQL réelles + 5 mocks de nettoyage)**, serveur arrêté puis PASS ; [CI ordinaire](https://github.com/Braoux/Softory/actions/runs/52775968002) distincte. Un UPDATE PostgreSQL est réellement exécuté puis rollback ; un vrai COMMIT est suivi d'une perte **simulée du retour applicatif local** avant STOP, pas d'une perte réseau PostgreSQL observée. La réserve fictive est maintenue et la clôture n'autorise pas de réémission. Pas de garantie hostile, externe, restauration de sauvegarde ou production.
- [#84](https://github.com/Braoux/Softory/pull/84), tête `ecc23a4d7d250fe56eb2fbb6425d5d5398fc3387` : [CI dédiée](https://github.com/Braoux/Softory/actions/runs/52776958877) **7/7 méthodes** avec pg_dump/pg_restore réels dans une autre base du même cluster de confiance, quarantaine CAS sous provenance et époque hors dump, accès worker refusé, réserve fictive 40 et grants révoqués ; aucun nouveau STOP, règlement ni reprise. Arrêt serveur puis PASS ; [CI ordinaire](https://github.com/Braoux/Softory/actions/runs/52776958900) distincte. Le [premier essai](https://github.com/Braoux/Softory/actions/runs/52776840478) a échoué avant tout test (nom de rôle PostgreSQL réservé), puis correction du seul nom. Aucune sauvegarde réelle, panne du custodian, autorité externe ou VM qualifiée.

La preuve contextuelle exige un checkout propre du répertoire d'expérience. Les workflows de transfert d'artefacts historiques restent verrouillés sur leurs branches sources et exclus de main, sans réarmement.

Les autres scénarios synthétiques disponibles à cette révision sont `revoked`, `ack-lost`, `no-verifier`, `refused`, `stale-consent` et `incomplete-discovery`. Les scénarios de porte d'arrêt (`--gate-scenario stop-before`, `stop-after-unknown`, `stop-after-observed`) restent synthétiques. Les scénarios de récupération (`--recovery-scenario restore-observed` et `restore-unknown`) et de supervision (`--supervision-scenario lifecycle`) sont aussi disponibles. Les modes réels sont refusés. Les reçus de publication sont fictifs, les coûts sont des unités synthétiques ; aucune PR GitHub n'est créée par le simulateur. La permission Node limite les accès du processus, mais ne remplace jamais l'isolation de l'exécuteur.

Résultats CI reproductibles sur révisions précises : [consentement #27](https://github.com/Braoux/Softory/actions/runs/49918535804), [PostgreSQL #20](https://github.com/Braoux/Softory/actions/runs/49915993589), [Git local #23](https://github.com/Braoux/Softory/actions/runs/49918793496), [préflight #28](https://github.com/Braoux/Softory/actions/runs/49918677092), [arrêt synthétique #30](https://github.com/Braoux/Softory/actions/runs/52555074806), [concurrence SQL #31](https://github.com/Braoux/Softory/actions/runs/52555379579), [règlement SQL #33](https://github.com/Braoux/Softory/actions/runs/52556278201), [diagnostic #37](https://github.com/Braoux/Softory/actions/runs/52557041226), [enveloppes #38](https://github.com/Braoux/Softory/actions/runs/52557577693), [restauration SQL #39](https://github.com/Braoux/Softory/actions/runs/52557703952), [restauration publication #43](https://github.com/Braoux/Softory/actions/runs/52559202992), [mandat versionné #44](https://github.com/Braoux/Softory/actions/runs/52559385870), [convergence #46](https://github.com/Braoux/Softory/actions/runs/52559791500), [registre et convergence #56](https://github.com/Braoux/Softory/actions/runs/52562542036), [mémoire #55](https://github.com/Braoux/Softory/actions/runs/52562519626), [preuve #51](https://github.com/Braoux/Softory/actions/runs/52561737063), [convergence #58](https://github.com/Braoux/Softory/actions/runs/52563177860), [convergence complète #68](https://github.com/Braoux/Softory/actions/runs/52567184229), [SQL intégré #68](https://github.com/Braoux/Softory/actions/runs/52567184213), [preuve Git #64](https://github.com/Braoux/Softory/actions/runs/52565226192), [interruptions client #66](https://github.com/Braoux/Softory/actions/runs/52566061407) (révisions exactes, pas nécessairement têtes courantes). Ces preuves restent bornées aux fixtures.

## Documentation et pilotage

- [Constitution](docs/foundation/constitution.md) et [registre des 54 décisions](docs/foundation/decisions.md) — invariants adoptés.
- [Cahier des charges](docs/specifications/requirements.md), [MVP](docs/specifications/mvp.md) et [traçabilité](docs/specifications/traceability.md).
- [Modèle du domaine](docs/domain/model.md), [architecture](docs/architecture/architecture.md), ADR et [modèle de menace](docs/architecture/threat-model.md) adoptés dans #45, avec [décision versionnée](docs/project/design-adoption.md) ; PR historiques [#5](https://github.com/Braoux/Softory/pull/5) et [#6](https://github.com/Braoux/Softory/pull/6).
- [Journal du simulateur historique](https://github.com/Braoux/Softory/blob/feat/26-consent-fixture/docs/project/progress.md), [candidat convergé historique #68](https://github.com/Braoux/Softory/blob/d2f65498a471365610d89c9fe23f1183569102ad/docs/project/progress.md), [journal de l'intégration #80](https://github.com/Braoux/Softory/blob/9687cc0cb25008a223ebeb94a32d74feef9863f4/docs/project/progress.md) et [journal expérimental PostgreSQL](https://github.com/Braoux/Softory/blob/e6fa436c479d0017ef72a42c941ccd10e84dceb1/docs/project/progress.md) ; [tickets ouverts](https://github.com/Braoux/Softory/issues) et [pull requests](https://github.com/Braoux/Softory/pulls).

### Prochaines priorités

1. Respecter l'adoption documentaire #45 et l'intégration inactive #80 : aucune mise en service ni autorisation de mission réelle n'est acquise.
2. Poursuivre la boîte d’envoi et la persistance transactionnelles, la preuve de clôture et la reprise réelle (#14) au-delà des fixtures locales #79/#83/#84, sans les assimiler à un fournisseur réel ou à une restauration opérationnelle.
3. Démontrer l'isolation, la vérification indépendante, la révocation et la reprise (#15), sans contourner les restrictions de l'environnement ; le rapport de VM dédiée reste attendu et son examen indépendant indispensable.
4. Appliquer les [portes et protocole de démonstration #65](https://github.com/Braoux/Softory/pull/65) et le [registre de qualification des 50 exigences](docs/project/mvp-qualification-ledger.md) (#17), uniquement après preuve des contrôles et autorisation spécifique d'une cible réelle.
5. Plus tard, qualifier trois missions bornées sur un dépôt de démonstration explicitement autorisé ; une mise en service reste une décision distincte.

Les changements doivent être liés à des tickets, vérifiés et documentés. Une PR réussie n'accorde aucun droit de production. Les capacités critiques restent désactivées tant que leurs contrôles et les autorisations applicables ne sont pas démontrés.

## Statut et contribution

Le projet vise un socle open source, mais **aucune licence précise n'a encore été adoptée**. Ne pas en déduire une autorisation de réutilisation ou de distribution. Les décisions importantes et les preuves doivent être documentées dans GitHub.

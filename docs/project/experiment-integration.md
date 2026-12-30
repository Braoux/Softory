# Dossier candidat — convergence des expériences locales

> **Portée du nouveau dossier consolidé :** les paragraphes ci-dessous sont l'historique exact du candidat #68, y compris les workflows alors présents. Le présent candidat contre `main` n'importe **aucun** de ces cinq workflows dédiés (PostgreSQL, ACK, mort client, artefact brut ni Git interjobs). Seules les sources expérimentales et les vérifications ordinaires locales restent proposées. Les preuves historiques demeurent liées aux branches/runs exacts cités. Voir [le périmètre et les limites du candidat consolidé](consolidated-candidate.md). Aucune relance ou nouvelle preuve de ces expériences.

Base de travail #65 `23f4ef3629a4c0b64bbce67f9af8c30bd230581a`, candidat unifiant des observations **strictement locales ou hébergées de fixture**, sans activation, adoption, client réel, transport externe, secret ni droit nouveau. Les 50 oracles opérationnels du [registre](mvp-qualification-ledger.md) restent non exécutés/bloqués.

| Source exacte | Import | Preuve historique, portée |
| --- | --- | --- |
| [#66](https://github.com/Braoux/Softory/pull/66) `437e0f7bc25593ee554ba6c7d6fa1b3cc635a9ff` inclut #61/#63 | `experiments/storage-atomicity`, `local-ack-fixture`, `client-crash-fixture`, script PostgreSQL et trois workflows dédiés exacts | #61 [PostgreSQL](https://github.com/Braoux/Softory/actions/runs/52564087020) : déclaration/outbox locale atomique, coupure backend, restauration sous quarantaine et fin du seul enfant de confiance. #63 [ACK Unix](https://github.com/Braoux/Softory/actions/runs/52565258633), #66 [client mort](https://github.com/Braoux/Softory/actions/runs/52566061407) : vrais échanges locaux, inconnue et règlement borné sans replay. Aucun transport/émetteur hostile/fencing ou effet externe. |
| [#64](https://github.com/Braoux/Softory/pull/64) `1a0a599ad46abbda47a3f645d7e193b0b1bff8e0` inclut #51/#60 | `experiments/independent-evidence`, `git-artifact-evidence`, deux workflows d'artefacts exacts | #51 [contextes](https://github.com/Braoux/Softory/actions/runs/52561737063), #60 [artefact brut deux jobs](https://github.com/Braoux/Softory/actions/runs/52563558041), #64 [Git local deux jobs](https://github.com/Braoux/Softory/actions/runs/52565226192). Objet/diff/commit du dépôt synthétique exact et preuve rehashée falsifiée refusée ; pas d'authentification distincte, artefact protégé d'auteur privilégié, dépôt externe ni PR GitHub créée par la fixture. |
| #59 fusionnée `58e56b2f9d9daefaac8367049f41b4fcf74e7828` | README main exact | Statut, commandes de simulation et limites préservés (référence publique exacte #58, pas de réécriture dans ce dossier). |

Les 28 chemins importés (13+15) étaient absents de la base #65 et leurs blobs/modes sont identiques aux sources. La CI standard combine les contrôles de #65 (70 tests Node, fixture et deux contrôles Python) avec le bloc de #51/#64 de preuve synthétique, ainsi que trois suites locales sûres distinctes. Le PostgreSQL standard de #66 est limité au cluster privé de fixture. Les workflows de branche dédiés ACK/client et des deux artefacts restent **garde branche exacte et première tentative**, donc ne sont pas réarmés par cette convergence : un job ignoré n'est pas une nouvelle preuve de transfert.

## Reproduction du candidat

Sur checkout **de la tête exacte de la PR d'intégration**, avec Node 24.24.0, Git et Python 3, dans un environnement de développement autorisé et isolé (données de fixture exclusivement) :

```sh
npm test
npm run simulate -- --fixture
python3 scripts/check_mvp_traceability.py
python3 scripts/check_qualification_ledger.py
bash experiments/independent-evidence/run.sh
python3 -B -m unittest discover -s experiments/local-ack-fixture -v
python3 -B -m unittest discover -s experiments/client-crash-fixture -v
python3 -B -m unittest discover -s experiments/git-artifact-evidence -v
```

Les trois suites unittest utilisent uniquement des répertoires temporaires, un socket Unix privé SQLite de fixture ou un dépôt Git temporaire sans remote (protocol.allow=never, config Git et credentials hérités écartés). Aucun fournisseur ou dépôt réel. Elles ne reproduisent pas les transferts bruts entre jobs ni la séparation administrative. Le bloc de preuve standard mesure le checkout réel ; aucune identité d'auteur indépendante ni protection d'artefact privilégiée n'en découle. Le script PostgreSQL exige PostgreSQL 16 et un cluster jetable de fixture, utilisateur ordinaire ; le workflow dédié l'exécute sur runner éphémère. Ne pas le lancer sur un hôte personnel/production ou une base existante. Les résultats d'ancienne branche restent distincts des résultats de CI de cette convergence.

## Isolation reste HOLD

Aucun workflow ni source de sonde de #28/#54/#62 n'est importé ou réarmé. [#54](https://github.com/Braoux/Softory/actions/runs/52562444909) : Bubblewrap installé mais baseline-permission-denied, réseau/fichiers non testés ; [#62](https://github.com/Braoux/Softory/actions/runs/52564746345) : KVM permission-denied/API non interrogée, prérequis noyau/arch gVisor seulement constatés. [#67](https://github.com/Braoux/Softory/pull/67) reste une proposition de qualification sur infrastructure dédiée et autorisée. Aucun test de frontière effectif ni repli.

Les bases SQL, les ACK locaux, preuves Git et mécanismes de l'application simulée restent séparés : leur présence sur une branche ne constitue pas un raccord de production. Les [portes opérationnelles](operational-gate.md) A–D, #14/#15/#17 et l'adoption distincte #45 restent nécessaires. Aucun état de preuve opérationnelle promu.

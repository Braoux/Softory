# Registre de qualification du MVP — 29 décembre 2026

Référentiel : [matrice des 50 M](../architecture/mvp-traceability.md). Relevé candidat sur la convergence #53 `91773737b8fe277906f7e9fe38978fc7f9710108`, [CI 65/65](https://github.com/Braoux/Softory/actions/runs/52562182070), et les PR d'expérimentation séparées citées. **Aucune exigence n'est déclarée qualifiée en production.** Une observation partielle ou synthétique ne constitue pas le résultat du futur oracle complet.

Complément de convergence : [#55](https://github.com/Braoux/Softory/pull/55) `9c8321700490b332777537af4aa74b39be9f0a9e`, [CI 57/57](https://github.com/Braoux/Softory/actions/runs/52562519626) et relecture indépendante GO synthétique ; [#54](https://github.com/Braoux/Softory/pull/54) `cc2c684e953c37fd354db3e571640a1d973ef8c9`, [contre-épreuve négative](https://github.com/Braoux/Softory/actions/runs/52562444909) : contrôle d'isolation non démontré. Les états des oracles opérationnels restent inchangés.

Complément de dossier intégré (candidat) : sources expérimentales des PR [#61](https://github.com/Braoux/Softory/pull/61) `cd6a8458bb3c2718562ec3be875373db97fbbc90` ([CI PostgreSQL](https://github.com/Braoux/Softory/actions/runs/52564087020)), [#63](https://github.com/Braoux/Softory/pull/63) `983a8d136012f53973b4bb40812f9b480285467d` ([CI ACK local](https://github.com/Braoux/Softory/actions/runs/52565258633)), [#66](https://github.com/Braoux/Softory/pull/66) `437e0f7bc25593ee554ba6c7d6fa1b3cc635a9ff` ([CI mort client](https://github.com/Braoux/Softory/actions/runs/52566061407)), [#51](https://github.com/Braoux/Softory/pull/51), [#60](https://github.com/Braoux/Softory/pull/60) ([CI artefact](https://github.com/Braoux/Softory/actions/runs/52563558041)) et [#64](https://github.com/Braoux/Softory/pull/64) `1a0a599ad46abbda47a3f645d7e193b0b1bff8e0` ([CI Git/artefact](https://github.com/Braoux/Softory/actions/runs/52565226192)). L'inventaire [#62](https://github.com/Braoux/Softory/pull/62) ([CI](https://github.com/Braoux/Softory/actions/runs/52564746345)) reste une observation négative KVM. Voir [intégration expérimentale](experiment-integration.md) ; aucun transfert externe de mission ou preuve positive de frontière.

- **Preuve limitée** : O-fixture = observation synthétique, O-SQL = test réel sur base locale de fixture, O-local = exécution locale/CI réelle sur fixture ; N = aucune observation pertinente, B = observation bloquée/diagnostic négatif.
- **Oracle opérationnel** : N = non exécuté dans le périmètre opérationnel requis ; B = bloqué par contrôle, autorité, intégration ou infrastructure manquante. Les 50 lignes sont N/B à ce relevé : aucun passage de porte.
- Les PR techniques restent ouvertes/candidates. L'exécution sur un dépôt de démonstration explicitement autorisé et les contrôles d'isolation n'ont pas eu lieu. #17 reste ouvert. Ne pas traiter la CI d'un préflight négatif comme un succès d'isolation ni l'empreinte d'un double comme un SHA vérifié de client.

| Exigence | Oracle prévu | Preuve limitée | Oracle opérationnel | Référence et limite observée |
| --- | --- | --- | --- | --- |
| PRO-001 | T-PRO-001 | O-fixture | N | #49/#52 : texte ambigu, zéro commande; pas d'interface réelle. |
| PRO-002 | T-PRO-002 | O-fixture | N | #27/#49 : proposition, consentement exact, refus et coût estimé. |
| PRO-003 | T-PRO-003 | O-fixture | N | #49/#52 : reconnexion même hôte, droits révoqués refusés. |
| INT-001 | T-INT-001 | O-fixture | B | #37/#43 : inventaire mémoire, zéro mutation ; accès GitHub autorisé réel absent. |
| INT-002 | T-INT-002 | O-fixture | B | #37 : lacune non observée et digest fictif ; SHA du dépôt réel non qualifié. |
| INT-003 | T-INT-003 | O-fixture | B | #44 : mandat incomplet ou périmé refusé ; contrôleur réel absent. |
| INT-004 | T-INT-004 | O-fixture | B | #19/#43 : candidat/permit stale refusé ; jumeau réel non disponible. |
| INT-005 | T-INT-005 | O-fixture | B | #36/#50 : arrêt logique et encours conservé ; déconnexion d'un connecteur et export réel non testés. |
| AGT-001 | T-AGT-001 | O-fixture | N | #25 : deux profils et équipes minimales différentes. |
| AGT-002 | T-AGT-002 | O-fixture | N | #25/#44 : identités de fixture ; journal complet et absence de fuite non qualifiés. |
| AGT-003 | T-AGT-003 | O-fixture | B | #40/#44 : octrois anciens refusés ; réaffectation opérationnelle non exercée. |
| AGT-004 | T-AGT-004 | O-fixture | B | #25/#38 : plafonds locaux et deux enveloppes ; profondeur/durée/concurrence durable non qualifiées ensemble. |
| AGT-005 | T-AGT-005 | N | B | Pas d'essai de remplacement de fournisseur ou authentification de modèle. |
| MIS-001 | T-MIS-001 | O-fixture | B | #44 : contrat typé, incomplet ou périmé refusé. |
| MIS-002 | T-MIS-002 | O-fixture | N | #25 : objectif ambigu/irréalisable bloqué ; DAG de dépendances réel non exécuté. |
| MIS-003 | T-MIS-003 | O-SQL | B | #39/#61 : coupure backend et restauration DB de fixture avec marqueur outbox ; #50 récupération mémoire, #66 réouverture SQLite après mort du client ; mission durable complète absente. |
| MIS-004 | T-MIS-004 | O-fixture | N | #38/#44 : plafond et consentement versionné ; replanning/escalade intégrée absents. |
| MIS-005 | T-MIS-005 | O-fixture | N | #49/#52 : texte non autorisé sans action ; arbitrage hors mandat réel non exécuté. |
| MIS-006 | T-MIS-006 | O-fixture | N | #25/#44/#50 : exécutant/observateur synthétiques ; attribution réelle de toutes les délégations absente. |
| MEM-001 | T-MEM-001 | O-fixture | B | #49 : tête et scope courant ; lecture croisée refusée, isolation de stockage non qualifiée. |
| MEM-002 | T-MEM-002 | O-fixture | N | #22/#49 : provenance, hypothèse, statut et version ; stockage réel absent. |
| MEM-003 | T-MEM-003 | O-fixture | N | #55 : retour attribué et qualifié sur échec significatif synthétique, leçon hypothèse jamais promue ; persistance et réel échec de mission non éprouvés. |
| MEM-004 | T-MEM-004 | O-fixture | B | #22/#49 : tombstone, tête courante, backup et lecture supprimée refusée ; sauvegarde réelle de mémoire non testée. |
| MEM-006 | T-MEM-006 | O-fixture | N | #22/#49/#55 : contestation attribuée, nouvelle tête contestée, ancienne copie et preuve obsolète refusées ; propagation générale des dépendances et réévaluation réelle absentes. |
| EXE-001 | T-EXE-001 | O-fixture | B | #28 : diagnostic indisponibilité, #44 refus local ; contrôleur opérationnel indisponible non exercé. |
| EXE-002 | T-EXE-002 | B | B | #28/#54 : préflight négatif, bwrap baseline-permission-denied code3, canaris réseau/fichiers non testés ; #62 /dev/kvm permission-denied, API non interrogée, gVisor noyau/arch seulement. Aucune frontière positive. |
| EXE-003 | T-EXE-003 | O-fixture | B | #49/#52 : texte libre ne crée pas commande ; exécuteur hostile et filtrage des secrets réels non testés. |
| EXE-004 | T-EXE-004 | O-SQL | B | #20/#31/#33/#61 : plafond sous chevauchement SQL et outbox locale atomique ; #38 enveloppes ; quota global opérationnel non qualifié. |
| EXE-005 | T-EXE-005 | O-fixture | B | #27/#44 : consentement lié au digest, stale/générique refusés ; vraie approbation critique absente. |
| EXE-006 | T-EXE-006 | O-SQL | B | #31/#33/#36/#39/#61 : courses SQL, fin constatée du seul enfant de confiance ; #50/#66 arrêt local ; fermeture effective hostile/non contournable du transport non démontrée. |
| EXE-007 | T-EXE-007 | O-fixture | B | #40/#44 : anciens grants et contrats refusés avant reçu ; effet externe non exercé. |
| EXE-008 | T-EXE-008 | O-local | B | #23/#64 : Git local et ref exacte sur dépôt synthétique, objets/diff reconstruits ; espace OS isolé et dépôt autorisé réels absents. |
| QUA-001 | T-QUA-001 | O-fixture | B | #19/#25/#21/#51/#60/#64 : rôles/processus/jobs distincts sous confiance commune ; identité authentifiée et artefact protégé de l'auteur privilégié absents. |
| QUA-002 | T-QUA-002 | O-local | B | #51/#60/#64 : checkout/context/commandes mesurés et objets Git synthétiques exacts ; preuve opérationnelle liée au SHA client absente. |
| QUA-003 | T-QUA-003 | O-fixture | B | #21/#51/#60/#64 : check absent/invalide et artefact rehashé refusés sur fixtures ; test obligatoire non applicable/autorité complète non exercés. |
| QUA-004 | T-QUA-004 | N | B | Pas d'épreuve de changement de critère avec autorisation indépendante. |
| QUA-005 | T-QUA-005 | O-fixture | B | #19/#43/#50 : reçu fictif ; #64 : parent/diff/marker de Git local, aucune vraie PR ni dossier authentifié de client. |
| QUA-006 | T-QUA-006 | O-fixture | B | #19/#50 : publication fictive uniquement ; aucune vraie fusion/déploiement ni permission externe. |
| QUA-007 | T-QUA-007 | O-fixture | N | #50 : journal, réserve incertaine, coût et reçus ; rapport opérationnel complet absent. |
| QUA-008 | T-QUA-008 | O-fixture | N | #25/#55 : équipe motivée, retour d'échec contextualisé et hypothèse sans droits nouveaux ; évaluation multidimensionnelle automatique et persistée des agents non démontrée. |
| SUP-001 | T-SUP-001 | O-fixture | N | #49/#52 : hôte commun, lecture filtrée après reconnect ; véritable UI durable absente. |
| SUP-002 | T-SUP-002 | O-fixture | B | #52 : refus/suspension/arrêt/reprise simulés, droits courants ; contrôle exécuteur réel absent. |
| SUP-003 | T-SUP-003 | O-fixture | N | #50 : trace ordonnée et coût, #52 vue minimale ; recherche attribuée acteur/mission/version persistée absente. |
| NFR-001 | T-NFR-001 | O-local | B | #51/#60/#64 : Node sans permission d'écriture déclarée, deux processus/jobs et artefact brut ; auteur privilégié, noyau et secrets réels non protégés par cette preuve. |
| NFR-002 | T-NFR-002 | O-fixture | B | #43/#49 : deux portées et lecture diagonale refusée en mémoire ; frontière OS réelle absente. |
| NFR-003 | T-NFR-003 | O-SQL | B | #39/#61 : coupure backend avant/après commit, outbox locale ; #63/#66 : ACK Unix perdu/mort client avant remise ou après ACK, aucune réémission ; #50 reçu fictif ; crash fournisseur/PR réelle non exercé. |
| NFR-004 | T-NFR-004 | O-fixture | B | #38/#50/#66 : enveloppes et coûts incertains rapprochés sur états synthétiques ; rapport unique opérationnel absent. |
| NFR-005 | T-NFR-005 | O-local | B | #51/#60/#64 : checkout/Node/argv/OS/arch et parent Git exact de fixture consignés ; politiques/environnement production exhaustifs non qualifiés. |
| NFR-006 | T-NFR-006 | O-local | B | #53 checkout CI propre et 65 tests ; dépôt client réel indépendant de Softory non exercé. |
| NFR-007 | T-NFR-007 | O-SQL | B | #39/#61 : restauration DB fictive, outbox conservée sous quarantaine, grants inactifs ; #49/#55 mémoire tombstones ; état complet effectif et autorité externe non qualifiés. |

### Reprise
Mettre à jour ligne par ligne sur résultat effectif et révision exacte. Ne pas promouvoir une observation partielle. Pour la prochaine étape, priorité aux contrôles indépendants et à l'isolation (#15), à la persistance des autorisations/arrêts (#14), à la supervision/mémoire (#16) et à l'autorisation spécifique d'un dépôt de démonstration (#17). Le dossier documentaire #45 est candidat à adoption, pas adopté.

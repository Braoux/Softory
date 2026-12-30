# Expérience locale #14 : réservation et intention atomiques
Ce test utilise Python 3.11+ (bibliothèque standard), des données fictives et un fichier SQLite temporaire. Aucun réseau ni connecteur. Depuis la racine :

```sh
python3 experiments/storage-atomicity/test_sqlite_reservation.py -v
```

Deux connexions réelles demandent chacune 70 unités sur un budget de 100. Des événements synchronisent une première transaction au point précédant le commit et une seconde connexion qui observe réellement le verrou d'écriture. Après libération du verrou, la seconde tente à nouveau et reçoit un refus métier. Une nouvelle connexion doit lire exactement une intention et 70 unités réservées. Deux pannes injectées, après la réservation puis après l'insertion de l'intention, ne doivent rien laisser après rollback. La réservation suivante doit pouvoir utiliser tout le reste du budget.

L'expérience vérifie ces oracles sous SQLite, qui ne permet qu'un écrivain à la fois. Elle ne démontre ni les garanties de concurrence PostgreSQL, ni l'idempotence de restitution, ni la résistance à une coupure d'alimentation, ni l'ordre arrêt/remise externe. Une panne injectée est une exception locale, pas une panne du processus ou de la machine. Rien ici ne constitue un adaptateur de production.

## Contre-épreuve PostgreSQL 16

`bash scripts/experiment_pg_reservation.sh` crée un cluster éphémère hors production (utilisateur ordinaire, socket Unix privé sans écoute TCP, aucune clé ni paquet à télécharger). Il attend d'observer les verrous des deux sessions avant de libérer l'écriture : deux demandes de 60 pour une capacité de 100 doivent produire exactement 60 et une intention. Une exception après les deux écritures doit conserver cet état. La CI Ubuntu standard du dépôt public observe ce test ; à la rédaction, seuls le contrôle de syntaxe Bash et les essais SQLite ont été exécutés localement. Confirmer l'exécution PostgreSQL dans la PR. Aucun test de départ externe, révocation, migration, crash machine ou restauration.

Une deuxième section de l'expérience PostgreSQL impose les deux ordres arrêt/remise avec chevauchement observable des sessions. Un vieux bail ou une génération périmée ne peuvent pas modifier l'état ; une remise fictive déjà engagée nécessite une transition de rapprochement distincte. La « remise » est exclusivement un marqueur SQL, pas un envoi ou un contrôle prouvé du transport. Aucun résultat à extrapoler à un fournisseur.

La troisième section crée un véritable dump logique de données synthétiques, le restaure dans une base de quarantaine locale et teste les droits d'un rôle en lecture. Autorité absente/ancienne : aucune projection. Après application des règles actuelles, seule la ligne encore autorisée est visible, pas celles supprimées ou révoquées. Ce test n'établit ni purge physique des archives, ni continuité après panne de l'hôte, ni exploitation réelle. Vérifier la CI du changement exact.

Enfin, le contrat d'admission local exige une autorité de fixture active de la génération courante avant toute réservation ou lecture d'un reçu. Une clé de requête est isolée par portée, acteur et type d'opération ; un digest ou montant modifié est refusé. Un résultat inconnu conserve la réserve et la révocation empêche aussi la restitution d'un reçu, sans effacer le coût réservé. L'expérience ne traite pas de l'identité réelle, de la hiérarchie des budgets ou de l'amorçage d'un transport.

## Convergence du contrat d'admission et de l'ordre d'arrêt

Les opérations `prepare`, `declare_departure` et `stop_scope` du même schéma expérimental acquièrent désormais le verrou de `scope_state`. Les oracles sur deux sessions simultanées sont : arrêt avant déclaration → 60 unités libérées ; déclaration avant arrêt → 40 retenues, 20 libérées. Le script observe le blocage entre sessions et relit les états persistés depuis une autre connexion. Les autres portées et la génération périmée restent interdites.

La déclaration est uniquement une écriture SQL locale. Le script ne possède pas de transport, ne réactive pas la portée, n'observe pas un fournisseur et ne prouve pas l'arrêt réel d'un émetteur. Les contrôles d'identité et de grant sont fabriqués. La qualification de ce changement dépend de la CI Postgres de sa révision exacte ; elle ne constitue pas une preuve d'exécution ou de reprise opérationnelles.

## Clôture et règlement (expérience suivante)

Après arrêt, les deux oracles `prepare`/arrêt sont exercés sous deux sessions chevauchantes sur le contrat unifié. Une preuve locale de clôture est enregistrée par une capacité synthétique distincte ; sans cet événement, même une absence apparente ne libère rien. `settle` vérifie la portée, la génération d'arrêt, la preuve, l'acteur, la clé, le digest, l'ancienne génération, le résultat terminal et son coût borné. La transition déplace la valeur réservée vers `spent` dans la même transaction, une deuxième session concurrente ne doit pas compter le coût deux fois. Indéterminé ou résiduel restent bloqués. La portée reste arrêtée ; aucune reprise n'est ici possible.

La valeur d'une preuve locale ne garantit pas la fermeture physique et un type d'observation n'est pas une attestation fournisseur. Ce test n'établit que la sémantique transactionnelle sous données fictives, dans la CI isolée. Aucun accès externe ni redémarrage opérationnel.

Le test de concurrence du règlement présente deux fois la même observation sous la même identité (idempotence du doublon). Le lot de correction conserve l'identité synthétique des acteurs de preuve et d'observation, interdit qu'un autre acteur reprenne silencieusement leur ID et impose l'unicité de l'ID d'observation par portée, y compris entre deux intentions différentes. Les autorités restent fabriquées ; le journal n'est pas une preuve d'identité réelle.

## Reprise autorisée, sans restauration de grants

Ce modèle prolonge le contrat local : l'arrêt place une portée en quarantaine. Le déverrouillage exige une clôture enregistrée, aucun encours incertain ou réservé et une décision synthétique exacte de l'autorité de reprise. L'état actif et la nouvelle génération ne créent aucun grant ; tous octrois de l'ancienne portée sont désactivés dans la même transaction, le journal de reprise conserve approbation et clôture. Le test doit démontrer les refus avant règlement, l'interdiction d'un grant futur prématuré, le rollback des trois écritures, l'unicité sous chevauchement de deux appels et la nécessité d'un octroi nouveau explicite après reprise.

La « quarantaine » est uniquement un invariant de ce contrat SQL. Il ne valide ni une restauration réelle d'un backup de ce contrat, ni l'arrêt physique de l'ancien émetteur, ni la récupération de processus, ni une activation de transport. Les identités et décisions sont fabriquées par le test, pas authentifiées ; le résultat dépend de la CI PostgreSQL exacte.

## Terminaison de processus SQL et restauration du contrat

Le runner éphémère prend une sauvegarde logique réelle avant les deux déclarations. Deux sessions sont ensuite arrêtées avec `pg_terminate_backend` en présence d'un verrou d'attente réellement observé ; le script relit leur état depuis une autre connexion avant et après. Avant COMMIT, la déclaration non commitée disparaît, après COMMIT l'inconnu reste durable. La seconde session peut avoir reçu son ACK SQL ; ce test ne provoque aucune perte d'ACK fournisseur ou panne hôte. Aucun transport n'existe.

La sauvegarde antérieure est restaurée dans une deuxième base isolée dont le rôle worker n'a aucun accès. La quarantaine globale est installée avant d'appliquer une entrée d'autorité. Le vieux snapshot est refusé ; pour deux portées de référence seulement, les états synthétiques lus dans la base source après arrêt sont comparés aux identités et générations restaurées. Le résultat attendu est une intention refusée avant déclaration sans réserve et une intention inconnue gardant 40 unités. Tous grants de la restauration restent désactivés, toutes portées en quarantaine, aucune activation/reprise. Ce protocole de fixture ne démontre ni origine/fraîcheur authentifiée d'une source d'autorité ni clôture d'un transport. Les résultats exacts sont ceux de la CI de cette révision.

## Boîte de déclaration locale et fermeture d'un processus de confiance

La nouvelle déclaration écrit un marqueur `local_outbox` durable (identité exacte de l'intention, génération, émetteur, digest et unités) dans la même transaction que le passage à l'état inconnu. Un règlement nécessite ce marqueur conforme ; un état altéré reste bloqué. La coupure avant commit annule les deux écritures, celle après commit conserve les deux ; la restauration de J/K doit aussi rapprocher le marqueur local sous quarantaine. Il n'existe aucun destinataire, route ou remise extérieure, donc aucun effet fournisseur.

Un petit enfant shell de fixture associé à son PID n'exécute que la déclaration SQL fixe dans le cluster privé. Après arrêt, son ancien grant est refusé ; le parent termine et attend l'exit de cet enfant précis alors qu'il attend un ordre, puis le harnais enregistre une clôture synthétique corrélée. Un règlement vérifie le marqueur, y compris une altération contrôlée refusée/rollbackée. Ce n'est pas un exécuteur Softory : absence de code hostile, transport, authentification, preuve contre d'autres émetteurs ou descendants, et aucune isolation qualifiée. Le résultat négatif #54 demeure un blocage ; aucun contournement. Les oracles restent à vérifier dans la CI de cette révision.

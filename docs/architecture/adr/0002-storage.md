# ADR-0002 · Stockage et coordination

**État :** candidat, à confronter à un prototype transactionnel. **Refs :** #9, #11 ; MIS-003, EXE-004/006, NFR-003/004/007.

**Décision candidate.** PostgreSQL pour le plan de contrôle durable ; doubles mémoire réservés aux tests locaux. Une base de référence pour autorité/version, réservations, transitions et boîte d'envoi permet de tester une transaction par engagement. Commencer par verrous ciblés ou isolation sérialisable pour les invariants multi-écritures ; les transactions annulées se réessayent depuis le début sans appel externe dans la transaction ([documentation PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html)). Un identifiant de requête et des contraintes de portée empêchent les doubles mutations. Une base transactionnelle ne fournit ni déduplication externe, ni clôture d'un émetteur obsolète.

**Alternatives.** SQLite simplifie l'installation monoposte mais un seul écrivain à la fois impose une autre validation de concurrence ([documentation SQLite](https://www.sqlite.org/isolation.html)) ; PostgreSQL ajoute administration et migrations. Un broker séparé facilite la montée en charge, mais ajouterait une frontière de cohérence et de l'exploitation avant une mesure de besoin. Ne pas adopter event sourcing complet pour le MVP.

**Expériences requises.** Concurrence et reprise sur un moteur réel, migrations et restauration en quarantaine, saturation du débit de la boîte d'envoi. Comparer les coûts d'exploitation avant toute infra facturée ; pas de fournisseur ni service payé choisi.

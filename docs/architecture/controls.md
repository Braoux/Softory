# Contrôles critiques
## Engagement
Une transaction logique sérialise contrôle de mandat, vérification de limites, réservation et inscription d'une intention durable. Le dispatcher vérifie de nouveau révocation et version au dernier point contrôlable avant envoi. Révocation et départ sont ordonnés par un mécanisme de clôture à démontrer; aucun appel externe n'est supposé atomique avec le stockage. Un appel déjà parti est un effet engagé à contenir ou réconcilier.
## Budget
Réserver un majorant avant appel; limiter sortie et durée; refuser les capacités dont le coût maximal ne peut être borné dans le mandat. Comptabiliser dépenses et engagements sans double comptage. En cas d'incertitude conserver la réservation jusqu'à réconciliation.
## Reprise
Journal durable des intentions, identifiants de corrélation, clés d'idempotence si supportées. Après panne, interroger l'état externe avant répétition. Si résultat non déterminable, bloquer et escalader.
## Isolation
Accès réseau refusé par défaut; fichiers et processus confinés; aucun socket d'administration ni secret brut accessible aux agents. Les opérations Git externes passent par une capacité bornée. Tester évasion, injection, accès croisé, révocation et restauration.
## Qualité
Validation distincte de l'exécution; critères versionnés, preuve liée au commit, contrôle de fraîcheur avant publication. Le validateur ne peut modifier le résultat qu'il vérifie. Échec ou preuve absente bloque validation.
## Menaces
Agent compromis, contenu hostile, fuite de secret, course de révocation, coût imprévisible, duplication d'effet, falsification de preuve, restauration de droits expirés. Les garanties restent à démontrer par tests négatifs; aucune conformité opérationnelle revendiquée.
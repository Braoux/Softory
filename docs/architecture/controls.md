# Contrats des contrôles critiques

Proposition #8. Les garanties ci-dessous sont des obligations de conception, pas des preuves d'implémentation.

## Autorité, réservation et départ

1. **Préparer** : à identité établie, intersecter droits valides de tous les niveaux et les restrictions ; vérifier risque, révision, versions, générations, échéance et borne. Une approbation critique est propre à l'action, cible, digest, contexte/version, durée et décideur habilité. Une transaction unique réserve sous les budgets ancêtres, journalise la décision et écrit l'intention et la boîte d'envoi. La réservation n'autorise pas le départ.
2. **Arbitrer le départ** : le seul adaptateur capable d'amorcer les effets arbitre le signal de révocation et le départ de manière linéarisable sur les portées applicables. L'hypothèse MVP est un détenteur actif par partition d'autorité, le transport passant exclusivement par lui. Une révocation publiée au point de contrôle avant remise au transport interdit la remise, y compris si une intention était réservée. Si la remise précède la révocation, l'action est engagée et suivie comme telle. Le signal est durable ; les générations incluent instance, projet, ancêtres et affectation. Aucun ancien détenteur ne peut utiliser l'adaptateur après perte de son droit : un bail seul ne suffit pas sans clôture effective au point d'envoi. En cas d'impossibilité d'établir l'ordre ou l'exclusivité, bloquer le départ. On ne tient pas de transaction SQL ouverte en attendant le fournisseur.
3. **Réconcilier** : crash entre marque de départ et observation fiable du fournisseur implique état incertain, même avec une boîte d'envoi durable. Réutiliser une clé d'idempotence seulement si l'adaptateur en démontre la portée et la durée ; sinon rechercher une preuve externe corrélée (identifiant, digest, révision). Pas de répétition automatique si l'effet reste indéterminé. Distinguer refus avant départ, échec sans effet établi, effet appliqué et effet résiduel. Délai écoulé n'est jamais preuve d'absence.

Le contrôle de transmission DOIT être testé avec deux travailleurs et barrières de synchronisation : arrêt avant/après, perte de bail, générations concurrentes, panne avant/acquittement après, instance et descendants. Le contrôle n'assure pas l'annulation d'une remise déjà engagée ; le journal expose son état sans promettre plus.

## Budget

Allocation enfant = montant consommé + réserves ouvertes + montant disponible dans l'enveloppe (mêmes unités). Les parents comptent une enveloppe enfant une seule fois ; une charge connue la ventile, ne l'ajoute pas à l'enveloppe. Exemple : sur 100, allouer 40 et consommer 15 laisse 40 engagés pendant l'ouverture ; après clôture, 15 restent dépensés, 25 sont libérés uniquement si les effets et réserves sont résolus. Retenir la borne d'un engagement incertain ; un timeout ne la libère pas. Les plafonds de profondeur, concurrence, durée, création, tentatives et ressources sont vérifiés dans la même admission. L'impossibilité de borner un coût bloque la capacité. Les règlements et libérations sont idempotents.

## Isolation et intégrité des preuves

Séparer fichiers, processus, environnement, réseau et quotas avec enforcement hors du code client. Aucun répertoire de l'hôte, socket d'administration, données d'autres projets ni accès direct aux fournisseurs. Entrées épinglées à une révision, artefacts traités comme non fiables, sortie filtrée et corrélée au contrat. Deux fixtures de périmètres différents et un arrêt forcé doivent démontrer les barrières avant utilisation de code réel.

Le dossier de preuve enregistre la révision, les critères et tests épinglés, l'environnement et ses versions, commandes, résultats et un vérificateur distinct ; le dossier est protégé contre réécriture par l'auteur. Résultats : réussi, échoué, non exécuté, non applicable (motif et contrôle indépendant). Une modification significative des tests ou critères exige justification et autorisation indépendante ; preuve périmée ou contrôle obligatoire non satisfait bloquent la validation. En amont de publication, lier autorisation, cible, base, référence attendue et commit validé. Vérifier la révision exacte que voit le fournisseur après publication ; si la base ou la tête change, retirer le statut vérifié et réévaluer. Ne jamais écraser une référence concurrente ni contourner les protections. Validation, intégration et déploiement restent distincts.

## Reprise et restauration

Restauration en quarantaine : ordonnanceur, adaptateurs d'écriture et agents arrêtés. Reconstruire vues depuis sources contrôlées ; rapprocher état externe, générations/révocations actuelles et registre des suppressions avant d'exposer les données ou d'émettre des engagements. Sans preuve que ces informations sont à jour, rester fermé. Nouvelle validation explicite de la reprise quand requise ; aucun ancien bail n'est restauré. Journaliser les résidus, approbations et paramètres de restauration sans secrets.

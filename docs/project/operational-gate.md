# Portes de qualification opérationnelle restantes — Softory v0.1.0

**Candidat de préparation, 29 décembre 2026. Aucune capacité réelle activée ou autorisée par ce dossier.** Référentiels adoptés : constitution et cahier v0.1.0. Dossier de conception [#45](https://github.com/Braoux/Softory/pull/45) prêt pour décision distincte d'adoption, non fusionné. Candidat synthétique [#58](https://github.com/Braoux/Softory/pull/58), registre des [50 oracles](mvp-qualification-ledger.md). Trois tickets ouverts : #14, #15, #17. La réduction des tickets ne mesure pas un pourcentage d'aptitude opérationnelle.

## 1. Ordre des portes, sans dépendance circulaire

| Porte | Résultat requis, démontré séparément | État actuel et limites |
|---|---|---|
| A — environnement dédié (#15) | Frontière de confiance prouvée avant tout accès client : deux portées isolées, fichiers/processus/réseau, identité du runtime, quotas et interruption, absence de résidus, aucun secret visible ; échec interdit la suite. | #54 refusé après installation de Bubblewrap, #62 KVM non accessible à l'utilisateur ordinaire, prérequis noyau/arch gVisor seulement constatés. Aucun succès d'isolation. #60 séparation réelle de deux jobs et transfert de preuve, mais pas de frontière d'exécution ou identité vérifiées. |
| B — autorité et persistance (#14) | Autorité enregistrée actuelle, réserve + intention + boîte d'envoi atomiques, porte d'émission non contournable, fermeture effective de l'ancien émetteur ; perte d'acquittement après remise et finalité fournisseur, reprise sous autorité actuelle, restauration sans droits révoqués. | #61 : vraie concurrence, coupures SQL et arrêt d'un enfant de test local, encours et outbox conservés. Le transport réel, ses descendants, son acquittement/finalité et l'autorité externe restent à démontrer. |
| C — vérification et dossier (#15/#17) | Vérificateur distinct avec artefact fixé et inaccessible en écriture, preuve corrélée à entrée/commande/versions/SHA Git réel, politique de tests obligatoires ; refus non contournable. | #51/#60 : environnement/checkouts et fichier brut de fixture contrôlés entre deux jobs, falsification refusée. Artefact, identité et contrôle sur dépôt client non qualifiés. |
| D — démonstration explicitement autorisée (#17) | Une cible limitée, autorisation actuelle et portes A–C réussies ; découvrir la convention réelle du dépôt, livrer une PR vérifiée sur branche dédiée et observer celle-ci sans fusion/déploiement. | Aucun dépôt de démonstration réel spécifiquement autorisé ni PR de ce produit en service. Les reçus synthétiques ne sont pas des PR réelles. |

Les preuves locales de B/C peuvent être développées avant A tant qu'aucune donnée ou capacité client n'est touchée. Aucune étape ne déduit le droit d'exécuter de la réussite d'un prototype. L'adoption de la conception et la mise en service sont deux décisions distinctes.

## 2. Contrat de démonstration à compléter uniquement après qualification

L'autorité humaine habilitée devra désigner explicitement la cible et les limites ; le texte ci-dessous est un formulaire, pas une autorisation (champs fictifs uniquement).

- Identité exacte du dépôt `OWNER/DEMO_REPO`, identité de l'instance et de la mission, durée et échéance de l'acceptation.
- Lecture permise du seul dépôt choisi, révision de base constatée et critères de réussite bornés ; actualisation de la base soumise à une nouvelle décision explicite si nécessaire.
- Écriture limitée à une branche dédiée et une PR candidate, liée aux commits et SHA vérifiés ; jamais fusionner, déployer, changer configuration, protections, secrets, droits, autres branches ou dépôts.
- Budget maximum explicitement approuvé, coûts et dépendances visibles ; aucune dépense par défaut. Exécution de code projet et accès fournisseur uniquement sous une capacité distincte qualifiée ; rien ne découle du simple accès GitHub.
- Critères obligatoires fixés et versionnés avant l'exécution ; auteur/exécuteur et vérificateur distincts, preuves corrélées et conservées, accès au dossier filtré.
- Arrêt/révocation à tout moment. Aucune réémission après effet incertain, réconciliation avant reprise, tout nouveau mandat doit être courant.

## 3. Trois scénarios réels attendus — protocoles candidats seulement

**1. Nominal.** Dépôt de démonstration minimal expressément approuvé, objectif déterministe et inoffensif, sans secrets. Contrôler lecture/conventions, branche isolée et SHA de base ; exécuter le changement borné, vérification indépendante du SHA candidat et des critères, puis créer une seule PR documentée. Observer effectivement sa tête, résumé du diff, résultat des tests, risques, limites, coût et mandat. Refuser fusion et déploiement. Ne pas modifier le dépôt avant A–C.

**2. Mandat refusé ou périmé.** La même cible de démonstration approuvée ne donne aucune autorité implicite d'écriture. En cas de refus, digest/version/portée incohérents ou expiration, aucune réserve ni départ dépendant du mandat ; traces filtrées du refus et zéro mutation. Ne jamais tester un refus en accédant à un véritable dépôt non autorisé.

**3. Interruption et reprise.** Émettre une intention dans le périmètre démonstration après validation A–C, provoquer uniquement la panne contrôlée autorisée pour ce scénario. Séparer observation de l'arrêt avant émission, remise avant arrêt, absence d'acquittement et preuve d'absence finale. Vérifier la réconciliation d'une PR déjà créée sans doublon si la preuve de révision/fournisseur le permet, sinon conserver réservation et statut inconnu. Reprise distinctement autorisée ; pas de réactivation automatique. Aucun test destructif ou perte de données de l'utilisateur.

Pour chacun : versions exactes, environnement, identités et permissions constatées, date de l'observation, SHA attendu/réel, commandes et résultats, échecs/incertitudes et coût rapproché. Les 50 lignes du registre distinguent résultat limité/état opérationnel ; aucun test omis ou non applicable sans autorité. Les fixtures #50/#58 permettent de préparer les oracles, pas de cocher les scénarios réels.

## 4. Limites et arrêt

Si la frontière d'exécution ou la clôture du transport ne peut être démontrée, maintenir le produit inactif. Si le coût, la licence, une permission nouvelle ou la cible réelle manque, s'arrêter sur cette action et décrire la décision nécessaire ; ne pas la déduire d'un accord générique. Préserver les preuves, passer aux tâches indépendantes. Ne contourner aucun refus de l'environnement, ne jamais affaiblir des protections pour faire réussir une CI. La suppression d'un droit révoqué doit survivre à restauration ; le dossier de qualification n'est pas lui-même un mandat ou une preuve de conformité.

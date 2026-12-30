# Restauration réelle du registre client PostgreSQL #83

Expérience locale synthétique, sans production, reprise opérationnelle, fournisseur externe, VM ni dépense. Source #83 inchangée et provider AF_UNIX #79 inchangé. Le risque précis est qu'un état actif restauré ressemble à un état actif courant : après perte de STOP ACK avant COMMIT fournisseur, gen1 reste actif ; restaurer le document ancien pourrait autoriser une nouvelle intention et un nouveau nonce STOP.

## Exécuter uniquement sur hôte Linux jetable
```bash
bash experiments/pg-stop-restore-fixture/run.sh
```
PostgreSQL16 préinstallé, Python 3 standard, utilisateur non-root. Un cluster temporaire privé, socket peer 0700, aucun TCP, aucun dépôt client, aucun téléchargement. Le runner réutilise la garde exacte d'identité/arrêt/nettoyage #83 et n'affiche PASS qu'après nettoyage confirmé.

## Contrat étroit
- pg_dump custom de la seule table du registre #83 (un scope synthétique), snapshot exact revision+digest, archive privée et bornée. Source custodian (table extérieure au dump) crée une identité d'instance indépendante et conserve le reçu d'archive exact. Le nonce historique ne crée aucune nouvelle autorité.
- Époque de destination fournie à la demande de restauration, unique et consommée dans la source de confiance avant création d'une autre base. Aucun réemploi de base ou de reçu. Source snapshot courant vérifié avant/après, aucune modification du registre source par la restauration.
- Base cible neuve, CONNECT public révoqué avant import, worker NOLOGIN/NOINHERIT, pas de droits de schéma ni de table. pg_restore transactionnel du dump généré localement, pas de format utilisateur arbitraire. Seul l'owner de confiance vérifie la provenance et le readback stale ; la base reste fermée et jamais exposée avant (ni après) la quarantaine.
- Une transaction modifie le document restauré sous CAS exact : quarantaine, réserve 40, dépense 0, terminal inconnu, grants révoqués ; présence d'un reçu de quarantaine lié à la provenance et époque. Aucune reprise automatique, aucune autorité de déblocage, aucune reconstitution de commande. Même le client normal #83 sous accès owner de test refuse effet, STOP, observation/reconciliation et settlement sans solliciter le fournisseur.
- Observer séparément le fournisseur actuel uniquement via le contexte ORIGINAL courant de l'intent, en cas de STOP tenté. Vraie fermeture avant/après COMMIT et effet terminal observable sous fermeture exacte, mais aucune observation ne modifie la quarantaine ou ne libère la réserve.

Tests réels : dump avant effet, effet réellement commis avec ACK perdu, STOP précommit vs postcommit avec dump antérieur actif, restauration dans autre base, relecture source et archive identiques, droits worker refusés réellement, aucune émission de l'ancien client, mauvais reçu/source/époque/dump, réemploi époque et dérive cible refusés. Contrôle owner-only d'une seule portée dans le cluster de confiance, pas de provenance cryptographique signée ni panne de ce custodian, pas d'acteur hostile OS/DB, pas de restauration distante ni de reconnexion autorisée, pas de preuve de prod ou VM. #14 reste à revue indépendante sans case automatique.

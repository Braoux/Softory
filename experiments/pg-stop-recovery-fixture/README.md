# Reprise d'arrêt : registre client PostgreSQL, fournisseur local #79

Expérience synthétique de confiance, distincte de l'ancienne preuve SQL pure et du registre SQLite #79. Aucun changement de fournisseur, d'autorité, de workflow historique ni de capacité opérationnelle.

## Exécuter uniquement sur hôte Linux jetable
```bash
bash experiments/pg-stop-recovery-fixture/run.sh
```
PostgreSQL16 préinstallé, Python 3 standard, utilisateur non-root. La commande construit un cluster privé temporaire, accès socket Unix peer 0700, aucun TCP, aucun dépôt client, aucune installation, aucun service externe. Le serveur SQLite/AF_UNIX #79 est réutilisé sans changement. Données et journaux synthétiques restent locaux. Arrêt borné : identité exacte du postmaster (PID, starttime Linux, répertoire et fichier PID) avant arrêt, vérification status=3 et absence du PID après. Toute tentative de démarrage ambiguë, identité/état inattendu ou arrêt non confirmé conserve le répertoire sans signal arbitraire ni suppression. PASS seulement après nettoyage confirmé.

## Contrat et preuves visées

Le registre de mission, la réservation 40, les grants synthétiques, la cible, la fermeture nonce/gen1→2, le statut attempted et l'identité de la preuve sont une seule ligne agrégée JSONB avec revision monotone. Chaque lecture et CAS utilise une vraie connexion psql fraîche ; la mise à jour atomique compare revision ET totalité du document. Aucune transaction ou verrou PostgreSQL n'est conservé pendant les appels AF_UNIX. Pas de client SQL général ni autorité réelle ; les SQL fixes et le processus parent sont de confiance.

L'effet fixe est déclaré durablement puis émis une seule fois (ACTUAL=15). Préparation de l'arrêt suspend localement et conserve 40. Seule l'instance qui a créé le nonce inédit reçoit un ticket éphémère, consommé avant le CAS attempted=1. Aucune réémission après ACK, absence d'ACK ou reconstruction d'une instance. Ni ACK, ni gen2 isolée ne prouvent la fermeture. Une observation distincte, cible/nonce/générations exacts, inactive et record durable du fournisseur, permet un CAS de reprise : réserve 40 intacte. Une seconde observation indépendante de l'effet sous cette fermeture exacte permet le CAS comptable, 0 réservé /15 consommés une fois, quittance exacte. Erreur SQL ambiguë : échec remonté, pas de réémission ; réouverture et lecture seules résolvent l'état durable. Une répétition explicite de lecture/settlement peut avancer la revision mais jamais doubler la dépense.

Les tests réels couvrent la perte de STOP ACK après commit (gen2 inactive) et avant commit (gen1 active), recréation de client sans ticket, ACK non autorité, deux observations réellement reçues avant deux CAS concurrents (fermeture puis règlement), mutations par une autre connexion avant CAS de cible/nonce/terminal/grant et aller-retour ABA, autre endpoint, suppression volontaire du record de clôture. Deux cas supplémentaires distinguent UPDATE PostgreSQL réellement exécuté puis rollback forcé avant COMMIT, et COMMIT réel suivi d'une perte simulée de réponse côté client avant émission STOP : nouvelle connexion relit attempted=0/1, fournisseur toujours actif, réserve40, aucune redéclaration. Le second cas ne simule pas un paquet PostgreSQL réellement perdu, mais coupe le retour applicatif après un vrai COMMIT. Tests mock séparés bornent les refus de nettoyage. Les mutations adversariales sont réalisées par le banc de confiance, pas un modèle hostile OS/DB.

**Non démontré :** crash matériel, rollback sauvegarde de ce nouveau registre, authentification/fencing véritables, permissions hostile worker, réseau distant, fournisseur externe, intégration production, VM/gVisor. Ne modifie aucune case #14 : revue distincte. Un échec est un HOLD, pas une preuve par simulation.

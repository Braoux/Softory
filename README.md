# Softory
Software factory

## Démarrage local — fixture de simulation

Utiliser la version Node indiquée dans `.node-version` (sans installation de dépendances) :

```sh
npm test
npm run simulate -- --fixture
python3 scripts/check_mvp_traceability.py
```

La commande affiche un résultat synthétique et déterministe. Seuls `--fixture` et les trois scénarios synthétiques `--scenario nominal|revoked|ack-lost` sont admis ; les autres modes sont refusés avec le code 2. Aucun accès à un dépôt client, modèle, secret ou fournisseur, et aucune exécution de commande ou ouverture de socket par le simulateur. La permission Node restreint les lectures du programme ; elle ne constitue pas l'isolation d'un futur exécuteur.

Ce socle utilise JavaScript avec annotations JSDoc, sans vérification de types automatisée. Les tests documentaires et de simulation ne prouvent aucun contrôle opérationnel. Aucun déploiement n'est configuré.

La fixture de mission testée en mémoire distingue autorisation, réservation, effet incertain et réconciliation synthétique. Le temps et les preuves sont des données de test ; aucune transaction concurrente, vérification de signature, persistance, isolation réelle ou politique de reprise n'est démontrée.

Exemple : `npm run simulate -- --scenario ack-lost`. Le reçu de livraison est synthétique et ne représente jamais une pull request GitHub.

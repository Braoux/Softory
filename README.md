# Softory
Software factory

## Démarrage local — fixture de simulation

Utiliser la version Node indiquée dans `.node-version` (sans installation de dépendances) :

```sh
npm test
npm run simulate -- --fixture
python3 scripts/check_mvp_traceability.py
```

La commande affiche un résultat synthétique et déterministe. Seuls `--fixture` et les quatre scénarios synthétiques `--scenario nominal|revoked|ack-lost|no-verifier` sont admis ; les autres modes sont refusés avec le code 2. Aucun accès à un dépôt client, modèle, secret ou fournisseur, et aucune exécution de commande ou ouverture de socket par le simulateur. La permission Node restreint les lectures du programme ; elle ne constitue pas l'isolation d'un futur exécuteur.

Ce socle utilise JavaScript avec annotations JSDoc, sans vérification de types automatisée. Les tests documentaires et de simulation ne prouvent aucun contrôle opérationnel. Aucun déploiement n'est configuré.

La fixture de mission testée en mémoire distingue autorisation, réservation, effet incertain et réconciliation synthétique. Le temps et les preuves sont des données de test ; aucune transaction concurrente, vérification de signature, persistance, isolation réelle ou politique de reprise n'est démontrée.

Exemple : `npm run simulate -- --scenario ack-lost`. Le reçu de livraison est synthétique et ne représente jamais une pull request GitHub.

Les tests de supervision exercent deux adaptateurs de fixture sur un état commun, une proposition lisible et des commandes approuver/refuser typées. Ils ne constituent ni une interface réseau ni une authentification, un stockage durable ou une autorisation d'agir.

La mémoire simulée vérifie la portée, la révocation, la provenance, la validité des preuves et les suppressions avant de restaurer une vue. Elle ne contient pas de base ni de sauvegarde réelle.

La composition d’équipe simulée choisit un acteur par rôle nécessaire pour deux profils fictifs. Sans vérificateur indépendant ou plafond suffisant, elle refuse de produire une proposition ; aucun modèle n’est invoqué.

`npm run simulate -- --scenario no-verifier` refuse la proposition : budget inchangé, aucune publication tentée. Un plan ne crée aucun mandat.

Les scénarios `refused`, `no-consent` et `stale-consent` refusent le départ de mission avant réservation. L’accord typé porte sur la version, le périmètre, le plafond et l’empreinte de la proposition synthétique courante. Il ne vaut pas autorisation réelle et ne remplace pas l’autorisation séparée de publication.

# Processus et scénarios du domaine
## Intégration
DemanderConnexion → contrôler lecture → inventorier → qualifier observations → diagnostic → proposer contrat → approbation → projet opérationnel. Lacunes bloquent uniquement actions dépendantes. Déconnexion révoque accès, contient effets engagés, restitue livrables et applique conservation.
## Mission
Proposer objectif, critères, risques et coût → autoriser contrat → réserver budget → planifier et affecter → exécuter tâches → vérifier indépendamment → valider résultat → publier livrable autorisé. Échec de publication ne transforme pas une preuve en échec technique; l'état de livraison reste distinct. Fusion et déploiement hors MVP.
## Délégation
Demander sous-mission → vérifier droits et profondeur → réserver allocation → créer contrat enfant → affecter → restituer preuves → agréger et réconcilier coûts. Révocation parent cascade aux descendants.
## Action
Demander → vérifier identité, mandat, risque, état, capacité et budget → réserver → engager → enregistrer résultat ou incertitude → réconcilier. Si refus, aucun effet externe. Si panne après engagement, ne pas rejouer sans preuve de l'état réel.
## Qualité
Soumettre artefact et révision → désigner vérificateur indépendant → exécuter contrôles → qualifier preuves → décision. Changement pertinent invalide preuves. Contestation documentée, arbitrage selon risque; pas de suspension automatique des règles.
## Scénarios négatifs
| Situation | Résultat attendu |
|---|---|
| Mandat révoqué entre planification et action | Refus au point d'engagement |
| Deux réservations concurrentes dépassent plafond | Au moins une refusée |
| PR créée mais réponse perdue | Réconciliation, aucune PR dupliquée |
| Agent tente de valider son propre travail | Refus de validation |
| Critère obligatoire échoué | Mission non validée |
| Connaissance contestée | Statut explicite, réévaluation et traçabilité |
| Dépôt modifié par humain | Réconciliation, pas d'écrasement |
| Limite de tentatives atteinte | Arrêt et restitution partielle |
| Agent réaffecté | Aucun héritage des droits expirés |
| Arrêt pendant appel externe | Confinement, signalement et réconciliation |
| Modèle interdit | Refus même si moins coûteux |
| Restauration après révocation | Droits non réactivés |
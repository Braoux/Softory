# Audit de cohérence constitutionnelle

**Version :** 0.1.0  
**Périmètre :** DEC-001 à DEC-054, [constitution](constitution.md) et [registre](decisions.md).  
**Statut :** résolutions de cohérence acceptées par le porteur du projet ; formulation normative intégrale adoptée le 16 décembre 2026 ([PR #3](https://github.com/Braoux/Softory/pull/3)).  
**Source de validation :** [commentaire d'audit dans l'issue #2](https://github.com/Braoux/Softory/issues/2#issuecomment-7785905033).

## Méthode et résultat

Lecture croisée des orientations validées sur huit cycles, recherche de conflits de portée et d'autorité, traduction en invariants, rattachement des décisions aux articles et vérification automatisée de la couverture des identifiants.

Le contrôle documentaire a trouvé 54 décisions uniques dans les commentaires de validation, 29 articles normatifs et une correspondance pour chacune des 54 décisions. Aucun identifiant supplémentaire non attendu n'a été trouvé dans les références d'articles.

Aucune contradiction directe nécessitant l'abandon d'une décision n'a été identifiée dans cette revue. Ce constat est limité à l'analyse documentaire : il ne prouve ni la conformité d'une implémentation (inexistante à ce stade), ni l'absence de toute ambiguïté. La revue n'est pas une validation indépendante par un tiers.

## Tensions et résolutions acceptées

| ID | Tension | Décisions principales | Résolution | Articles | Contrôle d'acceptation à prévoir |
| --- | --- | --- | --- | --- | --- |
| AUD-01 | Autonomie et contrôle humain | DEC-001, DEC-002, DEC-011 | Mandat préalable ; exécution autonome à contrat constant. Toute initiative nouvelle est proposée avant exécution. | 2, 8 | Refuser une action nouvelle non autorisée ; permettre une sous-tâche ordinaire couverte. |
| AUD-02 | Organisation dynamique et noyau protégé | DEC-003, DEC-005 | La structure des agents évolue ; les mécanismes de gouvernance ne sont pas un rôle d'agent modifiable. | 1, 4, 5 | Réorganiser sans altérer la politique ; bloquer une modification non autorisée du noyau. |
| AUD-03 | Délégation récursive et budgets | DEC-007, DEC-031, DEC-032 | Autorisations héritées, allocations réservées et comptabilisées ; aucun accroissement autonome des plafonds. | 9, 20 | Vérifier les délégations concurrentes, limites de récursion et tentatives d'augmentation. |
| AUD-04 | Apprentissage et auto-amélioration | DEC-012, DEC-017, DEC-018, DEC-049 | Réutilisation des connaissances dans le fonctionnement autorisé ; évolution fondamentale activée uniquement après revue indépendante et approbation humaine. | 10, 13, 26 | Réutiliser une stratégie existante ; bloquer l'activation d'une capacité nouvelle. |
| AUD-05 | Mémoire collective et confidentialité | DEC-014, DEC-016, DEC-054 | Cloisonnement par défaut, transfert d'enseignements généralisables et autorisés uniquement. | 11, 14, 29 | Refuser l'accès et les transferts non autorisés, y compris entre instances. |
| AUD-06 | Contestation et autorité | DEC-020, DEC-026 | La contestation ouvre un arbitrage ; elle ne suspend pas automatiquement la décision ni les règles supérieures. | 5, 6, 12, 15 | Contester avec preuves tout en maintenant les contrôles en vigueur. |
| AUD-07 | Persistance et révocation | DEC-009, DEC-010, DEC-028 | Identité et expérience peuvent persister ; les accès expirés ou révoqués ne persistent pas. | 7, 9, 18 | Réaffecter un agent sans héritage illégitime de ses anciens accès. |
| AUD-08 | Récupération et interruption | DEC-008, DEC-032, DEC-036 | L'arrêt et les limites prévalent sur toute récupération automatique. | 10, 20, 22 | Interrompre pendant une tentative et empêcher une reprise non autorisée. |
| AUD-09 | Validation et intégration | DEC-038, DEC-041, DEC-045 | Validation du résultat, intégration et déploiement sont distincts. Les exceptions restent autorisées, tracées et conformes aux invariants. | 23, 24 | Bloquer un déploiement non autorisé même après réussite de mission ; bloquer un contrôle obligatoire échoué. |
| AUD-10 | Auto-développement et noyau protégé | DEC-046, DEC-049, DEC-052 | L'usine produit des modifications candidates isolées, mais ne les active pas seule ; amendement formel pour les règles fondamentales. | 4, 26, 27 | Empêcher une version candidate de remplacer la version opérationnelle sans approbation. |
| AUD-11 | Continuité et déconnexion | DEC-028, DEC-053 | Préserver le patrimoine autorisé sans contredire les règles de conservation, de suppression et de révocation. | 14, 18, 28 | Restaurer sans réactiver des accès retirés ni des données dont la conservation est interdite. |

## Interprétations rédactionnelles adoptées

Les résolutions ci-dessus ont été acceptées. Les modalités ci-dessous précisent leur traduction normative et ont été validées avec l'adoption du texte :

- Une autorisation préalable explicite peut couvrir des catégories d'initiatives précisément définies, mais la proposition préalable reste obligatoire et aucune initiative hors couverture ne peut être exécutée.
- L'indépendance de la vérification est une séparation effective de responsabilités et de contrôle, pas nécessairement un agent permanent ou un fournisseur de modèle distinct.
- Une interruption bloque les nouveaux engagements et contient les effets en cours ; elle ne garantit pas l'annulation d'une action externe irréversible déjà engagée.
- Les cinq mémoires sont des périmètres logiques ; aucun nombre de bases de données ou de technologies n'est prescrit.
- L'universalité signifie adaptabilité et extensibilité, pas une compatibilité immédiate avec toutes les stacks.
- Les contrôles vérifiables et leurs limites doivent être explicités ; une capacité non conforme ne doit pas être activée.
- La restauration et les traces respectent les politiques de conservation et de suppression ; une sauvegarde ne permet pas de contourner la révocation.
- Le texte retient l'indépendance des modèles et l'extensibilité des interfaces sans fixer de fournisseur ni de technologie.

## Questions à traiter dans le cahier des charges et les ADR

| Sujet | Questions ouvertes |
| --- | --- |
| MVP | Périmètre initial des projets, connecteurs, missions et critères mesurables. |
| Autorités | Identité des approbateurs, délégations, conflits d'intérêts, procédures d'escalade et révocation. |
| Initiative | Format de proposition, portée des approbations préalables, durée de validité, traitement des changements de mandat. |
| Risques | Taxonomie, seuils, opérations exigeant une approbation humaine spécifique et règles d'exception. |
| Ressources | Budgets, plafonds, réservation en concurrence, précision des coûts et limites d'exécution. |
| Sécurité | Modèle de menace, isolation effective, contrôle des sorties, secrets, protection du noyau, procédures d'incident. |
| Mémoire | Qualification, invalidation, confidentialité, transferts, export, suppression et restauration. |
| Qualité | Indépendance des validateurs, preuve par version, contrôles applicables, mesure des performances et exceptions. |
| Exploitation | Déploiement, reprise, sauvegardes, observabilité, réversibilité et souveraineté des instances. |
| Architecture et licence | Choix de stack, modèles et fournisseurs, protocoles, stockage, modalités de distribution et licence. |

## Critères de sortie du ticket #2

- [x] Corpus de 54 décisions consigné et traçable.
- [x] Tensions de cohérence identifiées et résolutions acceptées.
- [x] Proposition de constitution rédigée, avec invariants, justifications, contrôles attendus, glossaire et amendement.
- [x] Couverture documentaire de chaque décision vérifiée.
- [x] Validation humaine explicite de la version intégrale.
- [x] Autorisation humaine d'intégration dans la branche principale (fusion suivie dans la PR #3).
- [ ] Vérification croisée avec le cahier des charges final du ticket #1.

Aucun test d'exécution n'est réalisé par cet audit documentaire. Les contrôles décrits sont des obligations de conception et des critères futurs, pas des résultats de tests existants.

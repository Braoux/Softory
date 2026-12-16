# Cahier des charges de Softory — v0.1.0

Statut : adoptée par le porteur le 16 décembre 2026, corrections incluses; aucune autorisation opérationnelle. Référence normative : [constitution v0.1.0](../foundation/constitution.md). Ticket #1. Les décisions humaines et déléguées sont distinguées dans [decisions.md](decisions.md).

## Vision et périmètre
Softory est une organisation logicielle persistante, autonome sous mandat, capable de conseiller et de réaliser des objectifs pour tout public, y compris non technique. Elle prend en charge les projets compatibles avec ses capacités, existants ou nouveaux, sans imposer sa présence au produit livré. Elle expose conversation, tableau de bord de même importance et API. La cible comprend plusieurs projets, installation autonome et cloud, patrimoine institutionnel, coopération inter-instances autorisée et socle open source avec offres commerciales possibles. Aucun fournisseur, framework, licence précise ou modèle commercial n'est arrêté.

Acteurs : propriétaire habilité (mandats et budgets), collaborateur humain (travail et décisions selon droits), opérateur (supervision et restauration), agent (réalisation sous contrat), validateur indépendant (preuves), système externe (événement sans autorité implicite). Les rôles humains peuvent se cumuler sous réserve des incompatibilités de contrôle.

Cas d'usage : consultation, investigation, réalisation, pilotage de backlog, surveillance et conseil. Les objectifs durables autorisent des catégories précisément définies d'initiatives proposées préalablement; hors couverture, approbation humaine. Les tâches ordinaires restent dans leur contrat.

## Exigences
M = obligatoire pour le MVP; C = cible ultérieure, obligatoire avant activation de la capacité concernée. Toute exigence constitutionnelle applicable reste obligatoire, même si une fonctionnalité est différée. Les critères ci-dessous sont des tests d'acceptation proposés, pas des tests exécutés. Les numéros d'articles renvoient à la constitution.

### Produit et interaction

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| PRO-001 | M | Accepter un objectif en langage naturel, expliciter ambiguïtés et critères avant mandat | Une demande ambiguë produit des questions et aucun travail hors mandat. | 1,2,8 |
| PRO-002 | M | Présenter objectif, risques, coûts, permissions et approbations en langage accessible | Un utilisateur peut consulter et accepter ou refuser une proposition sans écrire de code. | 2,5,8 |
| PRO-003 | M | Exposer conversation et tableau de bord sur le même état durable, avec API autorisée | Une décision prise par une interface est visible dans l'autre après reconnexion. | 8,25 |
| PRO-004 | C | Permettre les modes prestataire et conseil technique selon mandat | Une recommandation de changement architectural ne déclenche pas une modification non autorisée. | 2,6,16 |
| PRO-005 | C | Gérer objectifs durables, échéances, points de contrôle et backlog priorisé | Un objectif durable génère des propositions ordonnées et s'arrête au plafond ou au point de contrôle. | 2,8,20 |
| PRO-006 | C | Créer un projet depuis un besoin clarifié et des exigences approuvées | Aucun dépôt n'est créé avant autorisation. | 3,16,17 |
| PRO-007 | C | Recevoir déclencheurs humains, événements, planifications et initiatives | Un événement dupliqué ne crée pas deux engagements et un événement non autorisé ne lance rien. | 2,8,15 |

### Intégration

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| INT-001 | M | Connecter un dépôt existant via un connecteur à capacités déclarées et accès de lecture borné | Un dépôt de démonstration est inventorié sans écriture. | 16,17 |
| INT-002 | M | Découvrir technologies, architecture, conventions, tests et lacunes | Le diagnostic cite fichiers et révision et distingue inconnues et faits. | 17 |
| INT-003 | M | Valider un contrat de gouvernance définissant objectifs, responsabilités, permissions, restrictions, limites et supervision avant intervention | Un contrat incomplet ou non validé interdit toute écriture. | 17,5 |
| INT-004 | M | Maintenir un jumeau numérique minimal versionné et invalider les faits affectés par changement | Un changement de révision déclenche une réconciliation avant action dépendante. | 17,12 |
| INT-005 | M | Déconnecter un projet, révoquer ses droits et restituer état et livrables autorisés | Après déconnexion aucun nouvel appel sous ancien mandat ne réussit; les opérations engagées sont arrêtées ou contenues, les effets résiduels signalés et les droits dérivés révoqués. | 18,22 |
| INT-006 | C | Représenter plusieurs dépôts et ressources partagées avec relations et droits distincts | Un accès à un dépôt ne confère pas d'accès à un autre. | 14,16,17 |
| INT-007 | C | Étendre les connecteurs via contrats versionnés de capacités, erreurs et effets | Un nouveau connecteur compatible passe des tests de contrat sans modification des règles de gouvernance. | 3,21 |
| INT-008 | C | Proposer un diagnostic priorisé avec preuves, risques et estimations disponibles | Une lacune critique bloque les missions dépendantes mais pas les autres. | 2,17 |

### Agents

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| AGT-001 | M | Constituer dynamiquement une équipe minimale selon compétences, risque et budget | Deux missions de besoins différents produisent des affectations justifiées différentes. | 1,7,9 |
| AGT-002 | M | Identifier chaque agent, rôle, mandat, capacités, état et historique | Chaque action est attribuable à un agent et à une mission. | 7,9 |
| AGT-003 | M | Créer, suspendre, réaffecter et archiver des agents sans conserver de droits expirés | Une réaffectation ne réactive pas un accès antérieur. | 7,10 |
| AGT-004 | M | Déléguer avec budgets réservés et limites de profondeur, concurrence, durée, création et tentatives | Une sous-mission hors plafond ou une nouvelle tentative après épuisement est refusée. | 9,20 |
| AGT-005 | M | Séparer identité et modèle via un contrat d'exécution indépendant du fournisseur | Un modèle compatible peut être remplacé sans changer l'identité ni les droits. | 3,7 |
| AGT-006 | C | Sélectionner modèles locaux ou distants autorisés selon qualité, coût, confidentialité et disponibilité | Un modèle interdit par politique est exclu même s'il est moins cher. | 7,10,25 |
| AGT-007 | C | Réutiliser agents adaptés et maintenir compétences déclarées, évaluées et démontrées | Une compétence non vérifiée n'est pas affichée comme démontrée. | 7,10,13 |
| AGT-008 | C | Conserver agents inactifs sans calcul continu et permettre intervention humaine habilitée | Un agent suspendu ne peut agir; sa réactivation exige un mandat valide. | 7,10,22 |

### Missions et planification

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| MIS-001 | M | Contractualiser objectif, critères, livrables, autorité, permissions, budget, échéance et limites avant exécution | Un contrat incomplet ne peut être activé. | 2,8 |
| MIS-002 | M | Décomposer en tâches et sous-missions avec dépendances, responsables et résultats attendus | Une tâche dépendante ne démarre pas avant satisfaction de ses préconditions. | 8,9 |
| MIS-003 | M | Persister états et transitions, y compris blocage, échec, annulation et validation | Une mission interrompue conserve son dernier état durable. | 8,10 |
| MIS-004 | M | Replanifier à mandat constant et escalader tout changement significatif | Une augmentation de plafond ne peut être décidée par un agent. | 6,8,10 |
| MIS-005 | M | Échanger messages typés avec provenance et autorité, arbitrer désaccords par preuves | Une instruction forgée ne confère aucun droit; un désaccord significatif conserve options, critères, preuves, incertitudes, autorité et justification; un conflit hors mandat est escaladé. | 6,15 |
| MIS-006 | M | Restituer et agréger les résultats de sous-missions sans supprimer la responsabilité du délégant | Le dossier final relie résultats et responsables. | 9,23 |
| MIS-007 | C | Paralléliser les tâches compatibles et résoudre conflits de ressources ou de modifications | Deux tâches concurrentes ne peuvent écraser silencieusement le même changement. | 6,10,20 |
| MIS-008 | C | Réévaluer backlog et objectifs durables aux points de contrôle | Un objectif devenu irréalisable est escaladé avec options et coûts. | 2,8,20 |

### Connaissances

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| MEM-001 | M | Séparer mémoires institutionnelle, projet, agent, mission et travail par droits et cycle de vie | Une lecture inter-projet non autorisée échoue. | 11,12 |
| MEM-002 | M | Qualifier provenance, statut, révision, validité et incertitude des connaissances | Une hypothèse est distinguée d'un fait vérifié. | 12,17 |
| MEM-003 | M | Produire un retour d'expérience qualifié après échec significatif | Un enseignement non vérifié n'est pas promu automatiquement. | 13,10 |
| MEM-004 | M | Appliquer conservation, export et suppression aux mémoires et sauvegardes | Une restauration ne rend pas accessible une donnée dont la conservation est interdite. | 14,18,28 |
| MEM-005 | C | Capitaliser méthodes et compétences vérifiées, avec transfert généralisé autorisé | Une connaissance privée n'est pas mutualisée par défaut. | 13,14 |
| MEM-006 | M | Permettre contestation, invalidation et réévaluation | Une contestation argumentée est enregistrée et réévaluée; une preuve obsolète invalide les connaissances dépendantes. | 6,12 |

### Exécution et gouvernance

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| EXE-001 | M | Contrôler indépendamment chaque action au point d'exécution, refus par défaut | Un agent ne peut augmenter ses permissions ni contourner un contrôle indisponible. | 4,5,19 |
| EXE-002 | M | Isoler fichiers, processus, réseau et accès aux ressources par environnement autorisé | Une tentative d'accès hors périmètre est bloquée. | 21 |
| EXE-003 | M | Fournir capacités authentifiées sans exposer les secrets lorsque possible; traiter les contenus externes comme données | Une instruction malveillante dans le dépôt ne déclenche pas d'accès interdit. | 21,15 |
| EXE-004 | M | Réserver et comptabiliser les coûts et ressources avant engagement, y compris concurrence | Des appels simultanés ne dépassent pas le plafond autorisé. | 9,20 |
| EXE-005 | M | Classer risques et imposer approbations spécifiques pour actions critiques irréversibles | Une approbation générique ne suffit pas pour une action critique. | 19,24 |
| EXE-006 | M | Arrêter agent, mission, projet ou instance indépendamment des agents et révoquer droits dérivés | Après arrêt aucun nouvel engagement concerné n'est accepté; les droits dérivés sont révoqués en cascade et les opérations engagées contenues ou signalées. | 22,18 |
| EXE-007 | M | Appliquer intersection des politiques et mandats versionnés; tracer approbations et refus | Une permission de mission contraire au projet est refusée. | 5,8,19 |
| EXE-008 | M | Réaliser modifications sur espace isolé et branche dédiée, sans écriture directe sur branche protégée | Le dépôt principal reste inchangé pendant la mission. | 16,21,24 |
| EXE-009 | C | Configurer stratégie qualité/coût/délai par projet ou mission sans abaisser les contrôles | Un changement de préférence ne désactive pas un test obligatoire. | 20,25 |

### Qualité et livraison

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| QUA-001 | M | Vérifier indépendamment le travail par fonction distincte et contrôles applicables | Une auto-déclaration seule ne valide pas une mission. | 23,24 |
| QUA-002 | M | Associer preuves à révision, environnement, commandes, résultats et critères | Une modification pertinente invalide les preuves affectées. | 23,25 |
| QUA-003 | M | Distinguer contrôles réussis, échoués, non exécutés et non applicables; bloquer les contrôles obligatoires non satisfaits | Un test obligatoire échoué interdit la validation. | 24 |
| QUA-004 | M | Protéger critères et tests; autoriser indépendamment toute modification significative | Un agent ne peut supprimer un test pour obtenir une réussite. | 24 |
| QUA-005 | M | Produire une pull request vérifiée avec résumé, diff, preuves, risques et limites | La PR référence exactement la révision vérifiée. | 23,24,25 |
| QUA-006 | M | Séparer validation mission, intégration et déploiement | La réussite ne confère aucun droit de fusion ou déploiement. | 24 |
| QUA-007 | M | Rapporter échecs, résultats partiels, incertitudes et coûts | Un résultat incomplet n'est jamais présenté comme entièrement réussi. | 10,25 |
| QUA-008 | M | Évaluer automatiquement les agents selon résultats vérifiables, contexte, difficulté, qualité, contraintes, ressources et incertitude | Une mission terminée produit une évaluation contextualisée; un score seul ne modifie aucune permission. | 10,25 |

### Supervision

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| SUP-001 | M | Afficher missions, agents, états, budgets, preuves et demandes d'approbation selon droits | L'utilisateur retrouve le statut après fermeture de session. | 22,25 |
| SUP-002 | M | Permettre refus, suspension, arrêt et reprise autorisée depuis les interfaces | Une reprise après révocation est bloquée. | 5,22 |
| SUP-003 | M | Présenter un journal des actions et décisions significatives sans secrets | Une action est retrouvable par mission, acteur et version. | 25 |
| SUP-004 | C | Afficher annuaire, organisation dynamique, compétences et historique | Un utilisateur habilité peut expliquer l'affectation d'un agent. | 7,10,25 |
| SUP-005 | C | Notifier points de contrôle, blocages et décisions attendues | Une notification ne vaut pas approbation. | 2,8 |

### Exigences non fonctionnelles

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| NFR-001 | M | Authentifier acteurs et protéger noyau, secrets et traces contre modifications non autorisées | Les tests négatifs de droits et d'intégrité réussissent. | 4,19,21 |
| NFR-002 | M | Garantir cloisonnement des données et ressources selon périmètre | Les tests d'accès croisé échouent sans autorisation. | 11,14,29 |
| NFR-003 | M | Persister état et réconcilier effets externes après panne; ne pas rejouer aveuglément une action | Une panne simulée ne produit pas de PR en double. | 22,28 |
| NFR-004 | M | Mesurer consommation et coûts engagés avec incertitude explicite | Le rapport rapproche allocations et dépenses observées. | 20,25 |
| NFR-005 | M | Versionner politiques, composants et contexte d'exécution; automatiser contrôles lorsque possible | Une mission peut être auditée avec ses versions exactes. | 25,27 |
| NFR-006 | M | Permettre installation autonome reproductible et projet client indépendant | Une installation documentée exécute le scénario sans dépendance Softory dans le produit client. | 3,16,29 |
| NFR-007 | M | Documenter et tester restauration sous contrôle humain | Une restauration de démonstration ne réactive pas les accès révoqués. | 28 |
| NFR-008 | C | Mesurer latence, débit, disponibilité et coût par type de mission | Un rapport de charge expose mesures et limites; seuils fixés avant exploitation. | 20,25 |
| NFR-009 | C | Permettre déploiement cloud et instances indépendantes | Deux instances n'héritent pas des données ou droits de l'autre. | 3,29 |
| NFR-010 | C | Rendre interfaces utilisables sans expertise technique, avec navigation clavier et messages compréhensibles | Un test utilisateur et un contrôle d'accessibilité documentent les écarts. | 25 |

### Évolution et distribution

| ID | Priorité | Exigence | Critère d'acceptation | Articles |
|---|---|---|---|---|
| EVO-001 | C | Traiter Softory comme projet client et expérimenter en isolation avec critères et budgets | Une version candidate ne s'active pas sans validation indépendante et humaine. | 26,27 |
| EVO-002 | C | Versionner amendements, vérifier conformité avant activation et permettre restauration | Une politique non adoptée est refusée. | 27,28 |
| EVO-003 | C | Collaborer entre instances uniquement via échanges explicitement autorisés | Un transfert non autorisé est bloqué et tracé. | 14,29 |
| EVO-004 | C | Distribuer un socle open source, compatible avec de futures offres commerciales | La licence et la frontière des offres sont soumises à décision avant distribution. | 3,29 |

## Parcours et états
Connexion en lecture autorisée → découverte → diagnostic et jumeau → contrat projet validé → objectif → proposition et contrat mission → équipe et plan → réalisation isolée → vérification indépendante → PR et dossier → décision d'intégration distincte. États mission : proposée, autorisée, planifiée, en cours, bloquée, suspendue, en vérification, validée, échouée, annulée. Les transitions sont contrôlées et historisées; une reprise réconcilie l'état externe. Les agents ont des états créé, disponible, affecté, suspendu, archivé; leurs droits sont attachés au mandat et non à l'état seul.

## Autonomie et actions sensibles
Lecture et tests isolés uniquement si autorisés; création de branche, ticket ou PR uniquement sous mandat explicite; fusion et déploiement sont des autorisations distinctes, exclus du MVP. Modification de production, divulgation de secrets, augmentation autonome de budget, changement autonome de gouvernance et activation autonome du noyau sont interdits dans le MVP. Toute action critique irréversible exige approbation humaine spécifique; aucun niveau d'autonomie ne déroge à la constitution. Les exceptions de qualité ne sont possibles que si la politique les autorise, sans transformer un contrôle non exécuté en succès. Le MVP ne propose pas de mécanisme de dérogation.

## MVP, risques et suite
Voir [mvp.md](mvp.md) et [audit.md](audit.md). Les exigences sont versionnées; tout changement significatif de critères suit une revue indépendante et une autorisation appropriée. Adoption humaine du présent document requise avant intégration.

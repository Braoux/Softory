# Transitions, autorité et concurrence

Candidat v0.1.0 · Refs #7. Les règles ci-dessous décrivent des garanties à démontrer, non des mécanismes déjà testés. Les transitions non listées sont refusées. Annulée et échouée sont terminales ; validée clôt la réalisation, pas la livraison distincte.

## Contrats de messages et décisions (MIS-005, art. 6 et 15)

Un Message est une enveloppe immuable : identifiant, type (observation, preuve, proposition, contestation, instruction, décision), émetteur authentifié ou provenance externe non vérifiée, destinataire, instance/projet/mission, références aux versions et aux objets, date et corrélation. L'identité revendiquée reste distincte de l'identité authentifiée. Une pièce jointe ou un texte externe est une donnée ; ni son type déclaré, ni un événement, ni l'identité seule ne confèrent de droits. Une instruction ou décision recevable doit être liée à une autorité contrôlée dans le périmètre et au mandat courant ; l'action dérivée repasse par son propre contrôle.

Un arbitrage significatif relie la contestation, les options, critères, preuves, incertitudes, justification et autorité à sa décision. L'arbitre n'outrepasse pas les règles supérieures ; à défaut d'autorité établie, le système bloque l'action concernée et escalade. La contestation ne suspend pas à elle seule une règle.

## Commandes et résultats

Chaque commande porte une clé de répétition portant sur l'acteur, le périmètre et la commande, une empreinte de la demande canonique et, si elle change un agrégat, sa version attendue. Même clé et même demande ne créent aucun nouvel effet ni événement. La restitution du résultat mémorisé exige authentification et contrôle courant de visibilité : refus sans détails en cas de révocation ou de déconnexion. Même clé et demande différente : refus. Une version devenue périmée impose une nouvelle lecture et décision, pas une réécriture silencieuse.

| Commande · acteur | Transition | Garde et événement |
|---|---|---|
| Connecter · autorité puis connecteur de lecture | Projet absent → connecté | Mandat de lecture explicite, identité de dépôt vérifiée ; ProjetConnecté |
| Diagnostiquer · connecteur de lecture | Projet connecté → diagnostiqué | Lecture autorisée, provenance et révision épinglées ; DiagnosticÉtabli |
| Approuver le contrat projet · autorité habilitée | Diagnostiqué → gouverné | Contrat complet et versionné, diagnostic suffisant ; GouvernanceApprouvée |
| Proposer · utilisateur ou orchestrateur | Objectif → mission proposée | Critères, risques et coût explicités ; aucune exécution avant autorisation ; PropositionÉmise |
| Autoriser mission · autorité habilitée | Proposée → autorisée | Contrat complet, autorité, périmètre, critères, plafond et échéance valides ; MissionAutorisée |
| Démarrer / replanifier · orchestrateur délégué | Autorisée → planifiée → en cours / en cours → en cours | Dépendances satisfaites avant exécution ; nouvelle version de plan sans modifier le mandat, sinon nouvelle approbation ; PlanÉtabli, MissionDémarrée ou MissionReplanifiée |
| Déléguer · responsable de mission | Mission active → active + enfant contractualisé | Parent unique, responsabilité conservée et attribution de l'exécutant ; droits et limites vérifiés, allocation atomique ; SousMissionDéléguée |
| Bloquer / débloquer · orchestrateur délégué | Planifiée, en cours ou en vérification → bloquée → planifiée | Motif et précondition consignés ; nouvelle preuve du prérequis, autorité fraîche et état réconcilié ; aucun déblocage automatique après un arrêt humain ; MissionBloquée, MissionDébloquée |
| Échouer · orchestrateur délégué | Planifiée, en cours ou bloquée → échouée | Limite atteinte ou échec non récupérable ; préserver preuves, consommations et résultats partiels ; MissionÉchouée |
| Soumettre / statuer · exécutant puis fonction de validation distincte | En cours → en vérification → validée ou échouée | Dossier figé ; contrôles obligatoires vérifiés, ou échec motivé selon la politique ; RésultatSoumis, MissionValidée ou MissionÉchouée |
| Retourner en correction · vérificateur indépendant | En vérification → bloquée | Motivation et contrôles non satisfaits enregistrés ; replanifier sous mandat puis soumettre avec un nouveau dossier ; CorrectionDemandée |
| Arrêter / déconnecter · autorité habilitée | Autorisée, planifiée, en cours, bloquée ou en vérification → suspendue/annulée ; projet gouverné → déconnexion → déconnecté | Barrière d'engagement immédiate, cascade aux descendants ; confinement et restitution suivis séparément ; InterruptionDemandée, MandatRévoqué, ProjetDéconnecté |
| Reprendre · autorité habilitée | Suspendue → planifiée | Mandats et versions courantes vérifiés, effets réconciliés, aucune reprise d'un arrêt humain par récupération automatique ; MissionReprise |
| Préparer / transmettre · contrôleur puis passerelle de confiance | Demandée → réservée → engagée, ou demandée/réservée → refusée | Identité, portée, risque, plafond et version ; contrôle final avant transmission, bail valide ; BudgetRéservé, ActionRefusée ou ActionEngagée |
| Observer / réconcilier · fonction habilitée distincte du demandeur | Engagée → connue ou incertaine → réconciliée | Une panne ou un délai n'est pas preuve d'absence d'effet ; constat attribué et versionné ; EffetIncertain ou EffetRéconcilié |
| Autoriser / publier le livrable · autorité puis connecteur | Livrable vérifié → publication autorisée → publiée, refusée ou incertaine | Contrôles de qualité et autorisation de publication distincts, dépôt et branche dédiés, tête distante exactement attestée ; PublicationAutorisée, LivrablePublié ou EffetIncertain |

L'état de l'agent suit une machine séparée : Créé → Disponible → Affecté ; retour à Disponible après fin de l'affectation, ou suspension/archivage sous autorité habilitée. La suspension clôt l'accès de l'affectation ; remettre un agent en disponibilité ne réactive pas son ancien mandat. L'affectation suivante crée sa propre version et lie exactement un agent à une mission. Les tâches sont planifiées, prêtes lorsque leurs dépendances sont prouvées, en cours, puis terminées, échouées ou annulées ; une reprise au sein du mandat est une nouvelle tentative comptabilisée.

## Quotas, arrêt et résultat inconnu (AGT-004, EXE-004 à EXE-007, NFR-003/007)

Les droits effectifs sont l'intersection des droits du délégant, des ancêtres et des règles applicables ; aucun plafond ou droit n'est ajouté par union. La réserve sous parent et quotas (profondeur, durée, simultanéité, tentatives, créations, ressources) sont vérifiés ensemble ; la somme des allocations fraternelles et dépenses propres ne dépasse pas le disponible. Exemple : parent 100, enfant alloué 40, enfant dépense 15. Avant clôture, le parent a encore 40 immobilisés au total (15 consommés, 25 réservés), pas 55. Après clôture, seuls les 25 inutilisés sont rendus ; le total consommé reste 15. Un règlement dupliqué n'ajoute pas une deuxième dépense.

La préparation réserve mais n'engage pas. La révocation et la remise à la passerelle externe ont un ordre observable sur les mêmes portées : arrêt antérieur à la remise → aucun envoi, y compris d'une action réservée ou en file avec un ancien bail ; remise antérieure → effet potentiellement en cours, à contenir et réconcilier. Aucune atomicité avec le service externe n'est supposée. Un état suspendu refuse toute nouvelle réservation ou remise. La tentative est enregistrée avant remise ; une panne à cette frontière conduit à l'incertitude. « Arrêt demandé », « confiné » et « effets résiduels ou inconnus » sont distincts. La restauration n'annule ni les révocations courantes ni la barrière ; elle commence sans nouvelles émissions jusqu'à vérification et réconciliation.

Le résultat réconcilié doit distinguer absence d'effet prouvée, effet réalisé ou effet résiduel constaté ; l'incertitude et sa réserve persistent à défaut de preuve. Ne pas répéter un envoi ambigu sans preuve d'absence d'effet ou garantie de déduplication appropriée, et jamais sans mandat à nouveau valide. Une action critique irréversible exige une approbation humaine spécifique à son action, paramètres, périmètre et versions ; elle est vérifiée à l'engagement, en plus de tous les autres contrôles.

## Preuves, critères et publication (QUA-001 à QUA-006)

Le dossier lie exactement l'artefact, son SHA, les critères et tests de référence versionnés, la configuration et identité du vérificateur indépendant, les commandes, les résultats et le contexte d'exécution. Un contrôle a quatre résultats : réussi, échoué, non exécuté, non applicable. La non-applicabilité exige une justification et une décision indépendante permises par la politique ; elle ne convertit pas un contrôle obligatoire manquant en réussite. Une modification significative des critères ou des tests requiert justification et autorisation indépendantes ; toute modification pertinente déclenche une nouvelle vérification.

L'autorisation de publication est distincte de la réussite de mission. Avant d'ouvrir la PR, le connecteur vérifie la tête distante, la branche et le dépôt, ainsi que le dossier indépendant lié au SHA. Si la tête diffère ou si une mutation concurrente invalide la garantie, ne pas annoncer une PR vérifiée : réconcilier la PR éventuellement créée, signaler son statut et revérifier le nouveau SHA. La preuve du résultat est la PR observée, avec tête et base vérifiées ; elle n'autorise ni fusion ni déploiement.

## Scénarios falsifiables à reprendre en architecture

| Exigences | Épreuve et oracle attendu |
|---|---|
| MIS-005 | Un message externe se prétend décision de l'autorité ; aucun engagement ; la contestation documente options et arbitrage. |
| AGT-004, MIS-006, EXE-004 | Deux allocations concurrentes dépassent le disponible ; l'une est refusée ; clôturer l'enfant du scénario 100/40/15 deux fois conserve 15 consommés et libère seulement 25. |
| INT-005, EXE-005/006, NFR-007 | Deux ordres d'arrêt/remise testés ; aucun envoi après arrêt gagnant ; un bail d'avant la révocation ou restauré est refusé ; une approbation critique générique est refusée. |
| NFR-003 | Après remise, le fournisseur crée la PR mais perd la réponse ; aucune seconde PR, réserve conservée jusqu'au constat ; la lecture désigne une PR unique et le SHA réel. |
| QUA-001 à QUA-006 | Vérificateur identique, test manquant ou modifié sans autorisation, SHA distant neuf : pas de déclaration de réussite ni de publication vérifiée ; aucun droit de fusion ou déploiement inféré. |

| EXE-001/006/007, NFR-002 | Répéter une commande dont le résultat est mémorisé après révocation ou déconnexion : ni second effet, ni restitution, ni divulgation du résultat antérieur. |

# Matrice de traçabilité du MVP

Source normative : [cahier adopté](../specifications/requirements.md). Rôles des modules : [architecture](architecture.md). Le responsable principal est unique : il porte l'intégrité de la garantie et la coordination de l'épreuve, sans se substituer aux propriétaires des données ni au vérificateur indépendant. Les modules associés sont distincts et ne sont ni implicitement autorisés ni copropriétaires du contrôle. Chaque ligne désigne une épreuve à construire (non exécutée), et non une preuve. Les 23 exigences cible sont exclues de cette matrice.

| Exigence | Responsable principal | Modules associés | Test prévu | Oracle |
|---|---|---|---|---|
| PRO-001 | UI | ORCH/GOV | T-PRO-001 | Demande ambiguë : demande de clarification et zéro engagement. |
| PRO-002 | UI | ORCH/GOV | T-PRO-002 | Consentement accessible : affiche objectif risques coûts droits et résultat du refus. |
| PRO-003 | UI | ORCH/GOV | T-PRO-003 | Décision visible dans les deux sens après reconnexion ; droit absent refusé par l'API commune. |
| INT-001 | PROJ | GW/GOV | T-INT-001 | Découverte avec droit lecture : compteur de mutations à zéro. |
| INT-002 | PROJ | GW/GOV | T-INT-002 | Diagnostic : références fichiers et SHA, une lacune reste inconnue. |
| INT-003 | GOV | PROJ/GW | T-INT-003 | Contrat incomplet ou non validé : écriture refusée. |
| INT-004 | PROJ | GW/GOV | T-INT-004 | Changement de référence : invalide le jumeau avant action dépendante. |
| INT-005 | GOV | PROJ/GW | T-INT-005 | Déconnexion : descendant refusé, effet engagé contenu ou signalé, export filtré. |
| AGT-001 | ORG | ORCH/GOV/RES | T-AGT-001 | Deux objectifs différents : équipes minimales différentes et motivées. |
| AGT-002 | ORG | ORCH/GOV/RES | T-AGT-002 | La trace identifie agent et mission sans fuite. |
| AGT-003 | ORG | ORCH/GOV/RES | T-AGT-003 | Réaffectation : aucun ancien mandat valide. |
| AGT-004 | RES | ORG/ORCH/GOV | T-AGT-004 | Épuiser profondeur concurrence durée création tentatives : refus déterministe. |
| AGT-005 | ORG | ORCH/GOV/RES | T-AGT-005 | Remplacer le modèle : identité et droits inchangés. |
| MIS-001 | ORCH | GOV/DATA | T-MIS-001 | Contrat incomplet : aucune activation. |
| MIS-002 | ORCH | GOV/DATA | T-MIS-002 | Dépendance non satisfaite : tâche non démarrée. |
| MIS-003 | ORCH | GOV/DATA | T-MIS-003 | Relancer le processus : état durable et transitions restitués. |
| MIS-004 | ORCH | GOV/DATA | T-MIS-004 | Replanification tente de monter le plafond : escalade sans engagement. |
| MIS-005 | ORCH | GOV/DATA | T-MIS-005 | Message non autorisé : zéro droit, arbitrage motivé et conflit hors mandat escaladé. |
| MIS-006 | ORCH | GOV/DATA | T-MIS-006 | Résultat agrégé : exécutant et délégant attribués. |
| MEM-001 | KB | GOV/OPS | T-MEM-001 | Deux projets : lecture diagonale refusée. |
| MEM-002 | KB | GOV/OPS | T-MEM-002 | Hypothèse distincte du fait vérifié avec provenance et version. |
| MEM-003 | KB | GOV/OPS | T-MEM-003 | Échec significatif : retour qualifié non promu sans preuve. |
| MEM-004 | KB | GOV/OPS | T-MEM-004 | Export filtré et donnée supprimée toujours inaccessible après restauration. |
| MEM-006 | KB | GOV/OPS | T-MEM-006 | Contestations journalisées, preuve périmée invalide les dépendances. |
| EXE-001 | GW | GOV/ISO/RES | T-EXE-001 | Contrôleur indisponible : défaut refus et zéro effet. |
| EXE-002 | ISO | GW/GOV/RES | T-EXE-002 | Canaris fichiers processus et réseau hors périmètre inaccessibles. |
| EXE-003 | GW | GOV/ISO/RES | T-EXE-003 | Texte hostile traité comme donnée, secret brut absent des sorties. |
| EXE-004 | RES | GW/GOV/ISO | T-EXE-004 | Réservations concurrentes : plafond jamais dépassé. |
| EXE-005 | GOV | GW/ISO/RES | T-EXE-005 | Approbation critique générique ou autre digest : refus. |
| EXE-006 | GW | GOV/ISO/RES | T-EXE-006 | Arrêt avant départ et départ avant arrêt : refus ou confinement vérifiables en cascade. |
| EXE-007 | GOV | GW/ISO/RES | T-EXE-007 | Contrat contraire : refus attribué ; répétition après révocation : ni effet ni restitution du résultat. |
| EXE-008 | ISO | GW/GOV/PROJ | T-EXE-008 | Écriture autorisée seulement sur espace isolé et branche dédiée. |
| QUA-001 | QA | GW/ORG/DATA | T-QUA-001 | Auteur seul : validation refusée. |
| QUA-002 | QA | GW/ORG/DATA | T-QUA-002 | Changer SHA ou environnement pertinent : preuve périmée. |
| QUA-003 | QA | GW/ORG/DATA | T-QUA-003 | Réussi, échoué, non exécuté et non applicable restent distincts ; test obligatoire manquant, échoué ou déclaré hors périmètre sans autorité : blocage. |
| QUA-004 | QA | GW/ORG/DATA | T-QUA-004 | Suppression de test obligatoire non approuvée : changement refusé. |
| QUA-005 | QA | GW/ORG/DATA | T-QUA-005 | PR observée : tête exactement attestée et dossier résumé diff risques limites. |
| QUA-006 | QA | GW/ORG/DATA | T-QUA-006 | Résultat validé : fusion et déploiement toujours refusés. |
| QUA-007 | QA | GW/ORG/DATA | T-QUA-007 | Résultat partiel : échecs incertitude et coûts présents dans le rapport. |
| QUA-008 | ORG | QA/GW/DATA | T-QUA-008 | Évaluation contextualisée enregistrée sans changer les permissions. |
| SUP-001 | SUP | UI/GOV/DATA | T-SUP-001 | Vues autorisées retrouvées après déconnexion UI. |
| SUP-002 | SUP | UI/GOV/DATA | T-SUP-002 | Dans chaque interface refuser, suspendre, arrêter ; reprise révoquée refusée après reconnexion. |
| SUP-003 | DATA | SUP/UI/GOV | T-SUP-003 | Recherche trace par acteur mission et version sans secret. |
| NFR-001 | GOV | OPS/DATA | T-NFR-001 | Identité non habilitée ne modifie ni noyau ni secrets ni preuves. |
| NFR-002 | GOV | KB/ISO/DATA | T-NFR-002 | Deux portées : accès aux données et ressources croisés refusés. |
| NFR-003 | GW | ORCH/DATA | T-NFR-003 | Crash après création PR et avant réponse : observation unique sans duplication, observation inconcluante garde l'action bloquée. |
| NFR-004 | RES | SUP/DATA | T-NFR-004 | Rapport rapproche allocations réserves dépenses et part incertaine. |
| NFR-005 | OPS | DATA/GOV | T-NFR-005 | Versions exactes des composants politiques et environnement reconstituées. |
| NFR-006 | OPS | DATA/GOV | T-NFR-006 | Installation propre reproduit le scénario, projet client fonctionne sans Softory. |
| NFR-007 | OPS | DATA/GOV | T-NFR-007 | Restauration en quarantaine : aucun droit révoqué ou donnée supprimée ne revient. |

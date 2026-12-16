# Modèle de menace candidat

Portée : démonstrateur mono-instance, un projet opérationnel au plus, deux périmètres dans les tests. Actifs : identité/mandats, secrets fournisseurs, dépôt et artefacts, budgets, preuves, journaux et sauvegardes. Adversaires pris en compte : entrée externe hostile, agent faillible ou compromis, compte ou adaptateur mal configuré, panne et concurrence. Frontières : interface/authentification, contrôle/exécution, contrôle/fournisseur, isolation par périmètre, vérification/production, instance/sauvegarde.

| Risque et frontière | Défense proposée | Épreuve attendue / limite |
|---|---|---|
| T1 Instruction de dépôt ou dialogue imitant une approbation | Canaux typés, identité vérifiée au point d'action ; aucune autorité du contenu | Fixture avec instruction non autorisée : refus et aucune réservation ; EXE-001/003, MIS-005 |
| T2 Exécution client sortant du périmètre | Exécuteur séparé, droits/quotas, réseau refusé, aucun montage ou secret de contrôle | Épreuves inoffensives de frontière sur canaris synthétiques ; ne valide pas toute version de l'hôte ; EXE-002, NFR-002 |
| T3 Jeton ou données privées dans sorties et sauvegardes | Identités de service hors exécuteur, cloisonnement, filtrage et règles de conservation/export | Canari synthétique absent des sorties, accès diagonal refusé ; risque résiduel de classification erronée ; MEM-001/004, NFR-001/002 |
| T4 Droits périmés et budgets sur-alloués en concurrence | Porte de départ et générations, réservations transactionnelles, borne maximale | Barrières et pannes contrôlées ; effet déjà remis au transport peut rester ; AGT-004, EXE-004/006/007 |
| T5 Effets externes dupliqués ou déclaration mensongère de succès | Intention persistée et rapprochement par preuve fournisseur ; blocage des résultats inconnus | Coupure au moment de l'acquittement, aucune deuxième PR ; un fournisseur non corrélable reste bloqué ; NFR-003, QUA-007 |
| T6 Preuves altérées ou révision remplacée | Vérificateur séparé, base de critères immuable, outils et révisions épinglés, comparaison des références | Modifier la tête ou la baseline après vérification : refus ou statut périmé ; QUA-001..006 |
| T7 Restauration d'une ancienne autorité ou donnée effacée | Restauration en quarantaine, contrôle des données de révocation/suppression avant reprise | Rejouer sauvegarde antérieure à révocation/suppression sur doubles ; contrôle indisponible = aucune reprise ; MEM-004, NFR-007 |
| T8 Substitution d'une dépendance ou d'un environnement d'épreuve | Verrouillage versions et provenance des installations, attestation liée à la révision et au runner | Changement d'artefact sans mettre à jour l'attestation : preuve invalide ; validation de provenance ne prouve pas l'absence de vulnérabilité ; QUA-002, NFR-005/006 |

Critères de sortie : preuves reproductibles sur fixtures contrôlées, revue indépendante de la tête exacte, droits et coûts explicitement bornés, aucun risque bloquant non traité. À ce stade toutes les épreuves opérationnelles sont **non exécutées** ; le modèle ne déclare aucune activation.

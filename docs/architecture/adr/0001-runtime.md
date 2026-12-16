# ADR-0001 · Runtime du socle

**État :** choix réversible pour le socle local ; ne vaut pas adoption d'architecture ni activation. **Refs :** #9, #10 ; NFR-005/006, AGT-005.

**Décision.** Utiliser Node.js 24 et des modules JavaScript ESM pour le premier incrément sans dépendance d'exécution. Ajouter des contrats TypeScript à mesure qu'ils traversent plusieurs modules, associés à un contrôle statique explicite et reproductible. Retirer les annotations lors de l'exécution ne vérifie pas les types ([documentation Node](https://nodejs.org/download/release/latest-v24.x/docs/api/typescript.html)). Valider toutes les entrées externes à l'exécution, indépendamment du contrôle statique. Épingler la version effective en CI et garder les doubles sans SDK fournisseur dans le cœur.

**Alternatives.** Java/Spring offre des types et un écosystème transactionnel éprouvés avec un coût de démarrage et un socle plus lourd pour cette preuve locale ; Python raccourcit les prototypes et facilite les outils, mais ajouterait un second langage principal ou un effort supplémentaire pour les contrats partagés avec les interfaces. Node permet ici une chaîne commune avec le tableau de bord sans porter les droits dans la couche UI.

**Réexamen.** Mesurer installation, exécution locale, taille du socle et efficacité du contrôle statique sur les premiers incréments. Revisiter si le contrat s'avère difficile à vérifier, si la charge CPU du processus de contrôle exige un autre modèle ou si le déploiement reproductible ne tient pas. Le mode opérationnel reste désactivé.

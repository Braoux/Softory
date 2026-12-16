# ADR-0003 · Limites d'isolation et connecteurs

**État :** candidat, aucune capacité d'exécution autorisée. **Refs :** #9, #12 ; EXE-002/003/006/008, QUA-001/002, NFR-001/002.

**Décision pour le prototype.** Aucune exécution de code client : fixture et double déterministes, réseau absent de ce chemin. Ensuite, service runner séparé ; tester une isolation renforcée par sandbox de noyau utilisateur ou micro-VM selon plateforme. Un processus natif seul ne constitue pas une frontière ; un conteneur classique ne sera pas crédité de garanties non éprouvées, surtout s'il partage des privilèges de l'hôte.

**Conséquences et comparaison.** L'option noyau utilisateur vise une intégration compatible avec les outils de conteneurs, sous réserve de compatibilité et de preuve des restrictions ; la micro-VM sépare le noyau invité de l'hôte, avec davantage d'exigences d'infrastructure et de coût. Le risque du projet, le recouvrement des tests et la capacité effective de révocation priment sur la simplicité. Épreuves : isolation des canaris synthétiques, zéro secrets de contrôle, pas d'accès diagonal, arrêt observable et volumes limités ; échec ou preuve absente bloque la prochaine étape.

**Connecteurs.** GitHub est le premier adaptateur candidat, derrière commandes lecture/référence/publication à effet déclaré et vérifiable. Adapter l'idempotence aux capacités démontrées du fournisseur plutôt que l'imaginer. Commencer avec un double GitHub et un modèle déterministe ; aucune clé, jeton, destination client, consultation réseau ou coût fournisseur dans cet incrément. Fournisseur IA réel, plateforme d'hébergement, licence et activation restent ouverts.

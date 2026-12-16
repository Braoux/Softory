# Audit de cohérence et risques v0.1.0
Revue documentaire par le rédacteur, non indépendante. 73 exigences identifiées, 50 MVP et 23 cible; 29 articles référencés dans la matrice. La couverture d'identifiants ne prouve pas l'exhaustivité sémantique ni la conformité du futur logiciel.

| Tension | Résolution proposée |
|---|---|
| Autonomie durable / initiative préalable | Mandats bornés couvrant des catégories explicites; proposition préalable et escalade hors couverture |
| MVP réduit / invariants | Différer les capacités, jamais les contrôles applicables |
| Directeur technique / souveraineté | Conseil et arbitrage dans le mandat, pas d'autorité implicite |
| Économie / qualité | Préférences configurables sans affaiblissement des barrières |
| Agents persistants / révocation | Identité durable, droits temporaires |
| Collaboration / confidentialité | Échanges explicitement autorisés et contrôlés |
| Deux interfaces / MVP | Deux vues minimales du même état |
| Open source / sécurité | Code ouvert ne signifie pas données ni secrets ouverts |

## Risques et mesures
| Risque | Mesure |
|---|---|
| Explosion des coûts | Réservation, plafonds, arrêt et tests concurrents |
| Injection via dépôt | Données non fiables, contrôles indépendants |
| Faux succès | Vérification distincte, preuves liées au commit |
| Écrasement de travail humain | Branche isolée, réconciliation et conflits explicites |
| Fuite de données | Cloisonnement, capacités contrôlées, tests négatifs |
| Panne et duplication | État durable, réconciliation avant reprise |
| Complexité excessive | MVP borné et phases conditionnelles |
| Dépendance fournisseur | Contrats interchangeables, mesures de compatibilité |
| Utilisateur non technique mal informé | Présentation claire des risques et limites |
| Auto-modification incontrôlée | Activation humaine et contrôle indépendant |

## Questions ouvertes
Licence précise et frontière commerciale; architecture, stockage, isolation, protocole de capacités, fournisseur initial, dépôt de démonstration; seuils de risque, plafonds et métriques de performance, conservation, modèle de menace et critères techniques d'indépendance. Ces choix doivent être traités avant activation des capacités concernées, via ADR ou politiques, et ne sont pas réputés validés.

## Critères du ticket #1
Vision, intégration, agents, planification, cycle de réalisation, mémoire, gouvernance, exigences non fonctionnelles, supervision, MVP, risques et questions ouvertes : traités dans les documents. Exigences priorisées et critères proposés; scénario nominal décrit; actions sensibles explicites; aucun choix de stack définitif. Versionnement effectué sur branche de travail. La première version a été validée sous condition de cohérence; six écarts ont été corrigés dans la présente révision. Les corrections ont été validées par le porteur le 16 décembre 2026. Revue documentaire finale : 73 identifiants uniques, 50 M, 23 C; les six écarts recensés sont corrigés. Reste l'intégration. Le ticket #2 reste ouvert jusqu'à la validation croisée finale. Aucun test logiciel exécuté.
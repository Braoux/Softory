# Rapport de qualification dédiée : lecture hors VM (#15 / #17)

Ce contrôle est un **candidat de rapprochement syntaxique**, pas un vérificateur indépendant de l'exécution. Il ne lance aucune commande, VM, fixture, runtime, téléchargement, accès réseau ou projet. Il ne collecte ni données de VM ni journaux : il lit seulement une transcription fournie sur son entrée standard, au plus 4 Kio (plus un octet pour détecter le dépassement). Aucun résultat opérationnel, même en cas de transcript cohérent.

## Après la qualification déjà autorisée (ne pas la relancer pour ce contrôle)

Conserver en privé la sortie exacte du `qualify.py` de la révision [#76, 34397d8](https://github.com/Braoux/Softory/commit/34397d8561dc078f342e8d1329d4daabd8334461) et le code de sortie capturé immédiatement par la procédure du [guide hôte](HOST-README.md). Le format attendu contient **exactement deux lignes ASCII** : un seul objet JSON complet et `exit=<code décimal>` tel que capturé. LF/CRLF acceptés, aucune autre ligne. Ne pas corriger, compléter ou recréer un transcript manquant ou incohérent ; ne pas recopier des logs bruts. Ne pas mettre ce rapport dans le dépôt public.

Sur le poste hors VM, depuis ce dossier, avec Python 3 (stdlib seulement) :

```powershell
Get-Content -LiteralPath 'C:\chemin-prive\rapport-softory.txt' | py -3 -I -B .\review-report.py
$LASTEXITCODE
```

Sous Linux, équivalent : `python3 -I -B review-report.py < /chemin/prive/rapport-softory.txt`. Si l'entrée contient d'autres sorties, un message d'erreur, ou si le code externe est absent, conserver le constat **sans le nettoyer** : il reste non démontré. Si le transport Multipass ne rend pas le code attendu du programme (0 ou 3), le contrôle refuse l'association ; il ne déduit pas la cause et ne convient pas à une reprise automatique.

| Classification fixe | Code du contrôleur | Signification et suite |
| --- | ---: | --- |
| `reported-fixture-pass-unverified` | 4 | Déclaration positive au format exact, code guest 0 ; provenance et exécution non vérifiées. Arrêt et revue indépendante, jamais un succès opérationnel. |
| `reported-refusal-unverified` | 3 | Déclaration négative au format exact, code guest 3 ; catégorie fixe uniquement. Arrêt, disposition/quarantaine selon le guide si nettoyage incertain, pas de relance. |
| `invalid-or-inconclusive` | 2 | Données absentes, inattendues, contradictoires ou non vérifiables à ce format. Arrêt et revue ; ne pas en déduire une autre cause. |

Le contrôleur ne retourne volontairement **jamais 0**, même pour une déclaration cohérente. Il exige les ensembles exacts de clés et types, release, SHA256 d'archive, profil, `operational=false`, niveau de preuve et bornes du résultat. Clés dupliquées, supplémentaires, numériques ambigus (booléen/flottant pour entier), motifs inconnus, contradictions avec le code de sortie, données brutes et multi-rapports sont refusés. Aucun contenu libre n'est répété en sortie.

## Provenance et portée, séparées

Ce transcript ne contient ni nonce frais, ni signature, ni reçu indépendant de l'identité de la VM, de l'exécution, des processus ou du nettoyage. Le SHA256 d'archive déclaré peut être recopié : ce champ et un code 0 **ne sont pas une preuve indépendante**. Le rapport syntaxiquement cohérent reste un témoignage de l'opérateur. Une revue distincte doit vérifier la provenance autorisée, la révision exacte du kit, la préparation et la vérification hôte, l'identité de la VM dédiée et le contexte de collecte, puis identifier ce qui peut être corroboré indépendamment. Aucune preuve non disponible ne doit être reconstruite. Ne pas demander des logs sensibles ou modifier les protections pour obtenir cette preuve. L'absence de provenance ou toute incohérence reste HOLD.

Même une corroboration de ce résultat ne couvrirait que les canaris, le loopback et la terminaison des deux fixtures synthétiques du profil exact décrit dans [guest/README.md](guest/README.md). Les limites ne sont pas éprouvées en charge hostile ; un hôte hostile, vraie révocation, descendance, ressources, opérations fournisseur et projets réels restent non démontrés. #15/#17 restent ouverts. Ce candidat n'est ni une admission, ni un déclencheur, ni une validation administrative.

# Preuve Git locale réelle — deux jobs hébergés (#15 / #17)

Fixture de confiance seulement, adaptée de [#23](https://github.com/Braoux/Softory/pull/23) et du transfert d'artefact brut de [#60](https://github.com/Braoux/Softory/pull/60). Aucun dépôt client, réseau de mission, secret ou PR distante.

Le producteur crée un dépôt Git temporaire vide avec deux fichiers fixes. Il mesure les commits base/candidat, leurs payloads, arbres et blobs, les diffs brut et patch, la tête attendue et un marqueur atomique purement local. Git utilise un environnement épuré, aucune config système/globale, aucun hook, aucun remote et protocole externe interdit. Le JSON borné à 16 Kio ne contient que des données inertes et le contexte mesuré de checkout/parents de PR/runtime/commandes.

Le second job reconstruit les objets SHA-1 Git à partir des octets de la baseline fixe et des commits déterministes attendus. Il ne fait jamais de checkout, import ou exécution d'un objet reçu ; il compare contenu, structure exacte, diff, parent, marqueur et contexte actuel. Le digest recalculé ne rend pas une falsification acceptable. Un seul JSON brut est transféré par ID exact du même run, sans archive ni extraction ; le fichier original doit rester inchangé. Dix contrôles négatifs sont exécutés en mémoire par le verifier.

Le workflow déclenche exclusivement ces deux jobs standard GitHub-hébergés sur la PR de référence. Le préflight d'isolation #54 reste refusé et n'est pas réarmé. Les SHA Git ne sont pas des signatures ; deux runners sous la même autorité GitHub ne prouvent ni indépendance organisationnelle, ni isolation OS, ni protection contre un auteur privilégié, ni la qualification d'un dépôt client ou la création d'une PR. Aucun effet externe ni capacité d'exploitation.

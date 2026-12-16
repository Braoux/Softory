# Expérience locale : preuve synthétique, producteur et contrôleur distincts

Avec la version Node du dépôt, depuis la racine :

```sh
set -o pipefail
dir=experiments/independent-evidence
node --permission --allow-fs-read="$dir" "$dir/produce.mjs" |
  node --permission --allow-fs-read="$dir" "$dir/check.mjs"
node --permission --allow-fs-read="$dir" "$dir/verify.test.mjs"
```

Le producteur émet une constante synthétique. Le contrôleur, dans un autre processus et sans importer le producteur, relit seulement le flux JSON borné fourni par le pipe. Il compare le schéma, la révision, les critères et l'empreinte, puis recalcule les contrôles sur le texte inerte. Aucun chemin n'est accepté en argument, aucun contenu n'est exécuté.

Cette séparation et une empreinte publique ne prouvent ni l'identité du producteur, ni l'authenticité d'une attestation, ni l'isolation d'un environnement d'exécution. Les deux programmes restent modifiables par la même personne. Aucun accès réseau, dépôt réel, secret ou déploiement.

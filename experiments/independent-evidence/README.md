# Expérience locale : preuve synthétique, producteur et contrôleur distincts

Avec la version Node du dépôt, sur un checkout Git propre, depuis la racine :

```sh
bash experiments/independent-evidence/run.sh
```

Le harnais mesure le SHA de la révision réellement exécutée (sur une PR, le commit de fusion de test peut être distinct de la tête), refuse les modifications du répertoire d'expérience et les options/chemins Node hérités, neutralise la configuration Git ambiante et désactive les écritures optionnelles de l'index et transmet le même contexte aux deux processus. Le producteur émet un texte constant et un dossier v2 : révision de fixture, critères, empreinte du résultat, SHA Git du checkout, version Node, plateforme, architecture et commandes exactes. Le vérificateur indépendant du producteur relit un flux JSON borné, reconstruit le contexte attendu depuis l'argument et sa propre exécution, puis recalcule les contrôles du texte. Une altération du SHA, des commandes ou du contexte est refusée même si l'empreinte du texte reste correcte.

Le harnais est une mesure synthétique de CI, pas une autorité de déploiement. Les deux programmes peuvent être modifiés par l'auteur du dépôt ; le contexte n'est ni une signature, ni une preuve indépendante d'authenticité ou d'isolation, et le SHA du checkout n'est pas le SHA d'un projet client. Aucun chemin arbitraire, exécution de code fourni, credential, service réseau ou effet externe. La protection de l'artefact contre un auteur privilégié, l'identité authentifiée et une frontière d'exécution qualifiée restent à démontrer.

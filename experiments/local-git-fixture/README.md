# Démonstration : SHA attendu dans un dépôt Git local synthétique

Depuis la racine, avec Python 3 et Git :

```sh
python3 -B experiments/local-git-fixture/demo.py
python3 -B experiments/local-git-fixture/test_demo.py
```

La commande sans argument crée deux dépôts temporaires avec des fichiers inertes fixes, supprime automatiquement ces dépôts, et n'ouvre ni connexion ni PR. Elle montre qu'une transaction de références Git locale peut vérifier la tête attendue et créer un marqueur local, puis échouer sans créer ce marqueur en présence d'un commit intervenu entre-temps. Git utilise un environnement minimal, sans configuration Git système ou globale, sans modèles, sans hooks et sans protocole autorisé.

Ce résultat porte uniquement sur la transaction de références du Git local. Il ne prouve ni atomicité avec un service distant, ni séparation de permissions, ni isolation d'un exécuteur, ni vérification indépendante d'un vrai livrable.

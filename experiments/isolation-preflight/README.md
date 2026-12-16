# Préflight Linux / WSL (Softory #15)

Ce diagnostic exécute seulement un programme C synthétique compilé localement, jamais le code d'un projet. Bash, Bubblewrap, un compilateur C capable de lier statiquement et `timeout` doivent déjà être disponibles. Ne rien installer ou activer pour ce diagnostic. Ne pas utiliser `sudo`.

Depuis la racine du dépôt ou après téléchargement du fichier depuis une révision GitHub vérifiée :

```sh
bash experiments/isolation-preflight/linux.sh
# Ou, si le fichier a été téléchargé seul : bash linux.sh
```

Le script ne modifie aucune configuration. Il se limite à un répertoire temporaire supprimé en sortie, avec deux fichiers synthétiques. Le programme et le fichier prévu sont les seuls montages. Une seconde exécution exige un namespace réseau distinct (pas de requête Internet), lit le fichier prévu et vérifie que le second fichier synthétique, laissé à l'extérieur, ne peut pas être ouvert.

Renvoyer uniquement la ligne `status=...` :

| Résultat | Ce qui est établi |
|---|---|
| `preflight-passed` | Le namespace demandé démarre et les deux lectures de fixture sont conformes. |
| `baseline-permission-denied`, `baseline-failed`, `network-namespace-denied` ou `network-probe-failed` | Le poste n'a pas fourni cette preuve ; ne pas retirer de garde ni changer de permissions pour faire passer le test. |
| `missing-prerequisite`, `static-compiler-unavailable` ou `scratch-unavailable` | Ce préflight n'a pas pu démarrer ; aucune conclusion sur l'isolation du poste. |
| `preflight-failed` | Une lecture de contrôle n'a pas respecté l'attendu ; garder l'exécuteur désactivé. |

Un succès n'autorise ni le lancement d'un exécuteur Softory, ni l'utilisation d'un dépôt client. Il ne prouve pas l'absence de fuite, l'isolation des processus en général, la coupure de tâches réelles, les limites de ressources ou la séparation des clés.

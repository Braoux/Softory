# Contre-épreuve Bubblewrap sur runner GitHub-hébergé Ubuntu 24.04

[ADR-0003](../../docs/architecture/adr/0003-isolation.md) · [préflight historique inchangé](../isolation-preflight/README.md)

La règle du préflight local/WSL reste : aucune installation sur poste, aucune modification du noyau ou des permissions. L'essai distinct est limité à un runner **GitHub-hosted Ubuntu 24.04 jetable** de ce dépôt public. Seul le paquet Bubblewrap signé de la distribution (release noble) est installé via les dépôts apt système par défaut : `sudo` est réservé à l'installation apt ; aucun sandbox n'est exécuté avec sudo, aucun profil AppArmor, sysctl, mount hôte ou politique n'est modifié manuellement. Version dpkg et politique du paquet enregistrées ; binaire setuid/setgid refusé.

Le workflow `.github/workflows/isolation-hosted-bwrap-preflight.yml` est distinct, borné à cinq minutes, permissions dépôt `contents: read`, checkout sans credentials persistants et première tentative de la PR de référence. Il exécute **le même** `experiments/isolation-preflight/linux.sh`, en utilisateur ordinaire, sans repli. Toute indisponibilité, interdiction ou épreuve négative termine en échec explicite `evidence=not-demonstrated`, sans répétition ou assouplissement. Un succès prouverait seulement les deux lectures de fixture et la création du namespace dans cet environnement exact, pas une frontière de production, la coupure de tâches réelles, un accès client ni une activation.

Aucun changement du workflow ni du répertoire du préflight historique : celui-ci ne sera pas déclenché par cette PR. Aucun compte, secret, code client ou transport réel.

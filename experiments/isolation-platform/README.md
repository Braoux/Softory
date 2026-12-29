# #15 — Inventaire de prérequis d'une frontière différente

Ce lot ne réessaie pas Bubblewrap. Les résultats négatifs #28/#54 restent la référence de cette configuration ; aucun assouplissement de protection, paquet, privilège, exécuteur local ou machine n'est demandé.

| Piste | Source et prérequis | Décision |
|---|---|---|
| Bubblewrap | [Projet](https://github.com/containers/bubblewrap), #54 package installé mais création du namespace de base refusée | Ne pas retenter ce même poste ou modifier sa sécurité. |
| gVisor / noyau utilisateur | [Installation officielle](https://gvisor.dev/docs/user_guide/install/), [guide sécurité](https://gvisor.dev/docs/architecture_guide/intro/) : Linux et architecture compatibles, runtime à configurer dans une infrastructure autorisée | Les prérequis noyau/arch sont inventoriés seulement ; aucun runtime installé. Validation réseau, ressources, fermeture et séparation à réaliser. |
| micro-VM Firecracker | [Guide officiel](https://github.com/firecracker-microvm/firecracker/blob/main/docs/getting-started.md), [API KVM](https://docs.kernel.org/virt/kvm/api.html) : accès au contrôle /dev/kvm et image noyau/rootfs | Lire la disponibilité du périphérique et KVM_GET_API_VERSION sans créer de VM. Pas de changement ACL ni élargissement de droits. |
| Runner standard / conteneur classique | [Runners hébergés](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) ; #60 a séparé deux jobs et contrôlé un artefact brut | Preuve de séparation de jobs, pas d'isolation du code hostile/du réseau. Ne pas traiter comme solution de production. |

Le workflow utilise un runner GitHub-hébergé standard jetable, Linux, utilisateur ordinaire, tentative unique, avec un checkout sans conservation de credentials. La sonde présente des booléens/prérequis, pas de configuration de machine. Elle n'ouvre aucun accès réseau ni VM, ne teste pas l'isolation du système, ne relance pas #54 et ne touche ni projet client ni environnement utilisateur. Un résultat JSON, même favorable, ne remplit aucun critère de qualification opérationnelle.

**Suite conditionnelle :** uniquement sur une infrastructure explicitement autorisée conforme au budget, essai distinct avec deux portées, canaris fichiers/processus/réseau, quotas, arrêt et absence de résidus, aucun secret ni action client. Si la capacité requiert une modification de politique ou un budget, ne pas procéder ; documenter le besoin précis. Le choix reste candidat.

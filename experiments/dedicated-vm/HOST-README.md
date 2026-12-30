# Softory — préparation locale d'une VM Linux isolée (#15)

**Candidat d'infrastructure dédié, non activé ; aucun accès client, runner personnel GitHub Actions, secret ou donnée réelle.** Le choix du commanditaire est une VM locale dédiée sur Windows, avec Multipass (pilote par défaut HCS). Les constats négatifs #54, #62, #70, #71 et journal #72 sont conservés ; ce protocole ne modifie aucun contrôle de sécurité pour les faire réussir. Ce lot prépare seulement la frontière. Le premier test sera une action distincte, sur la VM créée, avec les fixtures inertes et le contrôleur du lot guest. Aucune isolation effective n'est déduite d'un prérequis, de HCS ou du NAT.

## Avant de lancer

Installer soi-même [Multipass Windows officiel](https://canonical.com/multipass/docs/latest/how-to-guides/install-multipass/) (MSI Canonical) si absent et si Windows le permet. L'installeur et les prérequis Virtual Machine Platform ne sont **pas** automatisés par ce script. Ne pas activer de fonctionnalité Windows, changer de pilote ou migrer des VM existantes pour contourner un refus ; le programme exige le pilote `hcs` déjà courant (documenté [local.driver](https://canonical.com/multipass/docs/stable/reference/settings/local-driver/)) et une version stable au moins 1.17 identique client/daemon. Le chemin standard `C:\Program Files\Multipass\bin\multipass.exe` est le seul utilisé. Si ce prérequis manque ou si l'installation nécessite une modification imprévue, interrompre et examiner avant tout autre geste.

Utiliser le bundle/checkout **complet de la révision candidate relue**, contenant les quatre fichiers explicitement autorisés sous `guest/` : bootstrap.sh, qualify.py, probe.c, extract.py. La branche de préparation seule n'est pas le bundle final ; le payload incomplet est refusé. Aucun téléchargement de branche arbitraire ni installation de package Windows par le script. Les trois sources guest sont épinglées au candidat exact #74 977210a3 (SHA dans le policy et dans le bootstrap), et les empreintes calculées sur le payload local vérifient le transfert, pas à elles seules la provenance du bootstrap : conserver une copie du paquet exact vérifié séparément et n'utiliser que celle-ci. Pas d'accès concurrent d'un autre opérateur, de modifications de la VM ou du bundle pendant la procédure.

Ouvrir PowerShell sur Windows, en utilisateur ordinaire, depuis le dossier contenant ces scripts. Ne pas changer la stratégie d'exécution globale ni élever les droits. Si un ZIP téléchargé est bloqué par la politique de sécurité, préférer le checkout Git exact relu ; si le blocage persiste, arrêter sans contournement :

```powershell
.\prepare-host.ps1
```

Sans option, **lecture seule** : contrôle local des fichiers et de Multipass, `version --format json`, lectures de `local.driver`, `local.privileged-mounts`, `client.primary-name`, `list --format json`. Vérifie aussi [local.privileged-mounts](https://canonical.com/multipass/docs/latest/reference/settings/local-privileged-mounts/) déjà à false et [client.primary-name](https://canonical.com/multipass/docs/latest/reference/settings/client-primary-name/) distinct du nom cible, sans les modifier. Le nom réservé unique `softory-isolation-lab` doit être absent de la liste de toutes les VM, quelque soit son état ; une VM supprimée mais non purgée reste un conflit. Une liste vide au sens JSON `{"list":[]}` est admissible, une réponse vide, null/malformée/incomplète est refusée. Aucune création, démarrage, montage, transfert ou mise à jour si l'action explicite n'est pas demandée. Sortie attendue `status=check-ready vm-created=false qualification=not-run`. Le test ne prouve pas que HCS pourra effectivement démarrer.

## Préparer explicitement

```powershell
.\prepare-host.ps1 -Prepare
```

1. Revérifie nom absent et pilote courant. Lance **uniquement** l'image Ubuntu 24.04 officielle par alias [Multipass launch](https://canonical.com/multipass/docs/latest/reference/command-line-interface/launch/) (4 vCPU, 6 Gio, disque 24 Gio demandés, timeout 600s). Alias non immuable : le hash d'image rapporté est enregistré si disponible, le guest contrôle effectivement OS/architecture/noyau/virtualisation. Aucun réseau bridgé, partage du dossier hôte, port publié ou changement de réglage global. Le NAT de gestion normal reste un moyen d'accès/installation et **ne prouve pas** l'isolement ultérieur des tâches.
2. Exige VM running, 4 CPU rapportés et zéro montage hôte avant de créer un dossier privé neuf dans cette VM. Transfère seulement quatre fichiers répertoriés via la [commande transfer](https://canonical.com/multipass/docs/latest/reference/command-line-interface/transfer/) et compare l'empreinte SHA256 de chacun après copie. Ni dépôt entier, ni dossiers personnels, ni credentials, sockets, fichiers de production. Revérifie état/pilote/montages/primary avant et après le bootstrap.
3. Exécute **seulement** le bootstrap dans la VM fraîche en utilisateur ubuntu, avec administration sudo normale du guest. Le bootstrap refuse WSL/conteneur/runner, exige Ubuntu24.04 x86_64 et virtualisation dédiée, refuse présence du marker ou du répertoire réservé au runtime, utilise les dépôts Ubuntu signés sans nouvelle source/keyring, installe les dépendances nécessaires, et télécharge la release gVisor officielle épinglée (65 941 532 octets et SHA256 f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a). Archive validée avant extraction contrôlée ; qualify.py, probe.c et extract.py exacts du candidat relu sont installés sous /opt/softory-dedicated-vm-v1/kit root:root0444 (répertoire0755) et leurs SHA vérifiés après copie. Seul l'extracteur exact vérifié est exécuté par root. Runtime et archive dans `/opt/softory-dedicated-vm-v1` root-owned. Aucun réglage sysctl/AppArmor/namespace ni démarrage de charge. Marker exact root:root0444 uniquement à la fin, version et acceptation du parseur explicites, **pas** preuve de sandbox. Les versions des paquets et le noyau sont visibles dans la sortie de préparation, jamais secrets.
4. Sortie attendue `status=prepared qualification=not-run operational=false`. Si une opération refuse ou échoue, arrêt : aucune relance automatique, utilisation d'une VM existante, suppression, reboot, compensation ou passage à un autre pilote. Une VM ou un répertoire partiellement préparés peuvent rester après un échec ; ne pas relancer avec le même nom. Examiner distinctement le constat avant toute autorisation de nettoyage. Ne pas supprimer une VM personnelle pour faire de la place.

## Qualification séparée, après préparation et revue du lot guest

Le script hôte ne lance **jamais** le qualificateur. Juste avant la qualification, réexécuter la vérification en lecture seule de l'instance préparée :

```powershell
.\prepare-host.ps1 -CheckPrepared
```

Elle doit retourner `status=prepared-vm-settings-confirmed qualification=not-run operational=false` (pilote, montages privilégiés désactivés, nom non-primary, VM Running/CPU4/montages vides). Elle ne constitue pas un témoin d'une absence absolue de données hôtes, mémoire/disque alloués ou identité hostile ; garder le contrôle exclusif du même environnement sans autre changement. En cas de refus, ne pas qualifier. L'owner déclenche ensuite explicitement, dans sa VM dédiée fraîche :

```powershell
$mp = Join-Path ([Environment]::GetFolderPath([Environment+SpecialFolder]::ProgramFiles)) 'Multipass\bin\multipass.exe'
$r = & $mp exec softory-isolation-lab -- python3 -I -B /opt/softory-dedicated-vm-v1/kit/qualify.py
$rc = $LASTEXITCODE
$r
"exit=$rc"
```

Ce transport stdout borné fournit le JSON du qualificateur et son code de sortie sans monter un dossier hôte ni exporter les logs bruts. Communiquer ces deux éléments **en privé** pour revue distincte. Le [contrôle hors VM du format de rapport](REPORT-README.md) peut être utilisé sans relancer la qualification ; il ne valide ni la provenance ni l'exécution. Un code non nul, absence de rapport ou résultat HOLD/REFUSED reste un échec/non démontré ; même le résultat positif ne serait qu'une preuve limitée à la fixture et à la frontière exacte (voir le lot guest). Aucun démarrage de Softory réel ou droit sur des projets clients. La preuve complète #15/#17 reste ouverte. Le script ne crée pas de runner GitHub auto-hébergé et ne donne aucun accès distant tiers. Pour interrompre la VM après cette opération, utiliser uniquement l'action explicite de l'owner sur ce nom précis (`& $mp stop softory-isolation-lab`), jamais arrêt global ni suppression automatique.

## Vérification de ce lot

Le workflow dédié ne peut exécuter que les tests PowerShell avec un transport **mocké** et le parsing Bash sous runners jetables standard ; il ne possède ni Multipass réel, ni VM, ni bootstrap exécuté, ni credentials. Les mocks couvrent les séquences exacte check/prepare, ancien nom même Deleted, liste invalide, driver/version refusés, concurrence au contrôle pré-launch, état/montage/CPU inattendus, refus de launch/transfert/digest/bootstrap. Le pipeline d'isolation déjà échoué (#70/#71) n'est pas modifié ou réarmé. Le résultat réel sur Windows Multipass et les apt/runtime du guest ne sont pas établis par ces tests.

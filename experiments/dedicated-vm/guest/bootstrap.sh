#!/usr/bin/env bash
# Explicitly invoked only inside the freshly opted-in dedicated Multipass VM.
set -euo pipefail
export LC_ALL=C
unset PYTHONPATH PYTHONHOME PYTHONSTARTUP PYTHONOPTIMIZE
umask 077
fail() { printf 'status=guest-preparation-refused reason=%s qualification=not-run\n' "$1" >&2; exit 2; }
[[ $# == 0 && $EUID -ne 0 && "$(id -un)" == ubuntu ]] || fail 'ordinary-ubuntu-user-required'
[[ -z "${GITHUB_ACTIONS:-}" && -z "${RUNNER_ENVIRONMENT:-}" && -z "${WSL_INTEROP:-}" ]] || fail 'hosted-runner-or-wsl-refused'
[[ "$(uname -m)" == x86_64 ]] || fail 'unsupported-architecture'
case "$(uname -r)" in *[Mm]icrosoft*|*[Ww][Ss][Ll]*) fail 'wsl-kernel-refused';; esac
. /etc/os-release
[[ "${ID:-}" == ubuntu && "${VERSION_ID:-}" == 24.04 ]] || fail 'unsupported-distro'
virt=$(systemd-detect-virt --vm) || fail 'dedicated-vm-required'
case "$virt" in microsoft|qemu|kvm) ;; *) fail 'unsupported-vm';; esac
container_rc=0
container_kind=$(systemd-detect-virt --container) || container_rc=$?
[[ "$container_rc" == 1 && "$container_kind" == none ]] || fail 'container-or-detection-refused'
[[ "$(hostname)" == softory-isolation-lab ]] || fail 'wrong-vm-name'
sudo -n true || fail 'guest-administration-refused'
marker=/etc/softory-dedicated-vm-v1
root=/opt/softory-dedicated-vm-v1
if sudo -n test -e "$marker" || sudo -n test -L "$marker" ||
   sudo -n test -e "$root" || sudo -n test -L "$root"; then
  fail 'prior-preparation-or-marker-exists'
fi
# No external input; the trusted host copied these exact files. Check the
# extractor again AFTER root-owned copy and BEFORE any root execution.
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
[[ "$here" == /home/ubuntu/softory-vm-qualification ]] || fail 'unexpected-payload-location'
# Exact guest candidate #74 977210a3e255a20639d5d290c42d3ccbee86b941.
declare -A pins=(
  [qualify.py]='bfae02a2fb17e4b241ea67e74598ec5788a4eb5d20a8185d19e8ec13844193f6'
  [probe.c]='c1a540907bf4c799f5500fce39c969ec96550a22d4bb2db15bbbd2ad0d29424d'
  [extract.py]='1fb6dab28d94be74e9b1d8c7f7b4e82a86e23fdfd03053bd6a298d827d794710'
)
for name in qualify.py probe.c extract.py; do
  [[ -f "$here/$name" && ! -L "$here/$name" ]] || fail 'reviewed-kit-source-unavailable'
  printf '%s  %s\n' "${pins[$name]}" "$here/$name" | sha256sum --check --status || fail 'reviewed-kit-source-mismatch'
done
# Atomic new root-owned directory. A failed partial preparation remains for
# diagnosis, with no marker. No retry, policy edit, daemon or automatic deletion.
sudo -n mkdir -m0755 -- "$root" || fail 'new-install-directory-refused'
sudo -n mkdir -m0755 -- "$root/kit"
[[ "$(stat -c '%u:%g:%a' "$root/kit")" == '0:0:755' ]] || fail 'kit-directory-identity-refused'
for name in qualify.py probe.c extract.py; do
  sudo -n install -m0444 -- "$here/$name" "$root/kit/$name"
  [[ "$(stat -c '%u:%g:%a' "$root/kit/$name")" == '0:0:444' ]] || fail 'root-owned-kit-identity-refused'
  sudo -n sha256sum -- "$root/kit/$name" | grep -Fx "${pins[$name]}  $root/kit/$name" >/dev/null || fail 'root-owned-kit-source-mismatch'
done
# Normal signed Ubuntu distribution packages inside this dedicated VM only.
# No source, keyring, sysctl, AppArmor or security policy is edited.
sudo -n apt-get -o Acquire::AllowInsecureRepositories=false -o Acquire::AllowDowngradeToInsecureRepositories=false -o APT::Get::AllowUnauthenticated=false update || fail 'signed-distro-update-refused'
sudo -n apt-get -o Acquire::AllowInsecureRepositories=false -o Acquire::AllowDowngradeToInsecureRepositories=false -o APT::Get::AllowUnauthenticated=false install -y --no-install-recommends ca-certificates curl zstd python3 gcc libc6-dev sudo || fail 'signed-package-install-refused'
for tool in curl sha256sum zstd python3 cc; do command -v "$tool" >/dev/null || fail 'dependency-missing'; done
printf 'guest-os=ubuntu-%s arch=%s kernel=%s virtualization=%s\n' "$VERSION_ID" "$(uname -m)" "$(uname -r)" "$virt"
dpkg-query -W -f='${Package}=${Version}\n' ca-certificates curl zstd python3 gcc libc6-dev sudo

url='https://github.com/gvisor/gvisor/releases/download/release-20261229.0/gvisor-x86_64.tar.zstd'
sha='f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a'
partial="$root/gvisor-x86_64.tar.zstd.partial"
archive="$root/gvisor-x86_64.tar.zstd"
sudo -n curl --fail --location --silent --show-error --proto '=https' --proto-redir '=https' \
   --connect-timeout 10 --max-time 180 --max-filesize 150000000 --output "$partial" "$url" || fail 'runtime-download-refused'
[[ "$(sudo -n stat -c %s -- "$partial")" == 65941532 ]] || fail 'runtime-size-refused'
sudo -n sha256sum -- "$partial" | grep -Fx "$sha  $partial" >/dev/null || fail 'runtime-digest-refused'
sudo -n chmod 0444 -- "$partial"
sudo -n mv -- "$partial" "$archive"
sudo -n mkdir -m0755 -- "$root/runtime"
# Root-owned archive, vetted exact extractor and fresh root-owned output path.
# No root workload, OCI creation or runtime launch. The pipe only extracts files.
zstd -dc -- "$archive" | sudo -n bash -c 'umask 077; exec python3 -I -B "$1" "$2"' -- "$root/kit/extract.py" "$root/runtime" || fail 'extract-runtime-refused'
[[ -x "$root/runtime/runsc" && "$(stat -c '%u:%g:%a' "$archive")" == '0:0:444' &&
   "$(stat -c '%u:%g:%a' "$root/runtime/runsc")" == '0:0:755' ]] || fail 'runtime-file-identity-refused'
version=$("$root/runtime/runsc" --platform=systrap --network=none --directfs=false --version) || fail 'runtime-parser-refused'
[[ "$version" == $'runsc version release-20261229.0\nspec: 1.2.1' ]] || fail 'runtime-version-refused'
printf 'runtime-version=release-20261229.0 archive-sha256=%s flags-parsed=explicit\n' "$sha"
# Marker written only after verified asset extraction and parser. No overwrite.
sudo -n bash -c 'set -eC; umask 222; printf "%s\n" SOFTORY_DEDICATED_DISPOSABLE_VM_V1 > /etc/softory-dedicated-vm-v1' || fail 'marker-creation-refused'
[[ "$(stat -c '%u:%g:%a' "$marker")" == '0:0:444' ]] || fail 'marker-identity-refused'
echo 'status=guest-prepared qualification=not-run'

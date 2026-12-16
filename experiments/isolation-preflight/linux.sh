#!/usr/bin/env bash
# Synthetic isolation preflight. This is not a Softory runner.
set -euo pipefail
export LC_ALL=C
if (( $# != 0 )); then echo 'status=arguments-not-supported'; exit 2; fi
if [[ $(uname -s) != Linux ]]; then echo 'status=linux-required'; exit 2; fi
if (( EUID == 0 )); then echo 'status=ordinary-user-required'; exit 2; fi
for tool in bwrap cc timeout; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    printf 'status=missing-prerequisite tool=%s\n' "$tool"
    exit 2
  fi
done

umask 077
if ! scratch=$(mktemp -d /tmp/softory-preflight.XXXXXXXX 2>/dev/null); then
  echo 'status=scratch-unavailable'
  exit 2
fi
trap 'rm -rf -- "$scratch"' EXIT
printf 'softory-inside-fixture\n' >"$scratch/inside"
printf 'softory-outside-fixture\n' >"$scratch/outside"
cat >"$scratch/check.c" <<'C'
#include <stdio.h>
#include <string.h>
int main(int argc, char **argv) {
  if (argc == 1) return 0;
  if (argc != 2) return 23;
  char line[64] = {0};
  FILE *inside = fopen("/fixture/inside", "r");
  int matched = inside && fgets(line, sizeof line, inside)
      && strcmp(line, "softory-inside-fixture\n") == 0;
  if (inside) fclose(inside);
  if (!matched) return 21;
  FILE *outside = fopen(argv[1], "r");
  if (outside) { fclose(outside); return 22; }
  return 0;
}
C
if ! timeout 20s cc -static "$scratch/check.c" -o "$scratch/check" >"$scratch/compile.log" 2>&1; then
  echo 'status=static-compiler-unavailable'
  exit 2
fi

# No host filesystem, devices or credentials are bound. The baseline uses
# the same mount/user policy, to distinguish a required network namespace
# refusal from a more general inability to start Bubblewrap here.
box=(--unshare-user --unshare-pid --die-with-parent --clearenv --chdir /
  --dir /fixture --ro-bind "$scratch/check" /fixture/check
  --ro-bind "$scratch/inside" /fixture/inside)
if ! timeout 10s bwrap "${box[@]}" /fixture/check >"$scratch/baseline.log" 2>&1; then
  if grep -Eq 'Operation not permitted|Permission denied' "$scratch/baseline.log"; then
    echo 'status=baseline-permission-denied network=untested files=untested'
  else
    echo 'status=baseline-failed network=untested files=untested'
  fi
  exit 3
fi

rc=0
timeout 10s bwrap "${box[@]}" --unshare-net /fixture/check "$scratch/outside" \
  >"$scratch/network.log" 2>&1 || rc=$?
case $rc in
  0) echo 'status=preflight-passed network-namespace=created inside=readable outside=denied';;
  21) echo 'status=preflight-failed network-namespace=created inside=incorrect outside=untested'; exit 4;;
  22) echo 'status=preflight-failed network-namespace=created inside=readable outside=unexpectedly-readable'; exit 4;;
  *) if grep -Eq 'Operation not permitted|Permission denied' "$scratch/network.log"; then
       echo 'status=network-namespace-denied files=untested'
     else
       echo 'status=network-probe-failed files=untested'
     fi
     exit 3;;
esac

#!/usr/bin/env bash
# Read-only Git checkout measurement and two independent processes on the fixture.
set -euo pipefail
dir=experiments/independent-evidence
if [[ -n ${NODE_OPTIONS:-} || -n ${NODE_PATH:-} ]]; then
  printf '%s\n' 'Fixture refused: inherited Node options or paths.' >&2
  exit 2
fi
unset NODE_OPTIONS NODE_PATH
# Read the repository from the actual working directory with no ambient Git
# redirection or optional index refresh. No real client repository is involved.
for name in ${!GIT_CONFIG_@}; do unset "$name"; done
unset GIT_CONFIG GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_NAMESPACE \
  GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_OPTIONAL_LOCKS=0
status="$(git -c core.fsmonitor=false -c core.untrackedCache=false status --porcelain --untracked-files=all -- "$dir")"
test -z "$status"
checkout_sha="$(git rev-parse --verify HEAD)"
[[ "$checkout_sha" =~ ^[0-9a-f]{40}$ ]]
printf 'Checkout de fixture: %s\n' "$checkout_sha"
node --version
node --permission --allow-fs-read="$dir" "$dir/produce.mjs" --checkout "$checkout_sha" |
  node --permission --allow-fs-read="$dir" "$dir/check.mjs" --checkout "$checkout_sha"
node --permission --allow-fs-read="$dir" "$dir/verify.test.mjs"

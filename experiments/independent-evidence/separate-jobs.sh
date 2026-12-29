#!/usr/bin/env bash
# Separate hosted-job evidence fixture; never run artefact content.
set -euo pipefail
umask 077
dir=experiments/independent-evidence
[[ $# == 1 && ( "$1" == produce || "$1" == verify ) ]]
[[ "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${RUNNER_OS:-}" == Linux && $EUID -ne 0 ]]
[[ -d "${RUNNER_TEMP:?}" && ! -L "$RUNNER_TEMP" ]]
[[ -z "${NODE_OPTIONS:-}" && -z "${NODE_PATH:-}" ]]
unset NODE_OPTIONS NODE_PATH
for name in ${!GIT_CONFIG_@}; do unset "$name"; done
unset GIT_CONFIG GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_NAMESPACE \
  GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_OPTIONAL_LOCKS=0
[[ "$(pwd -P)" == "$(git rev-parse --show-toplevel)" ]]
status="$(git -c core.fsmonitor=false -c core.untrackedCache=false status --porcelain --untracked-files=all -- "$dir")"
test -z "$status"
checkout_sha="$(git rev-parse --verify HEAD)"
[[ "$checkout_sha" =~ ^[0-9a-f]{40}$ ]]
printf 'Fixture role=%s checkout=%s\n' "$1" "$checkout_sha"
node --version
if [[ "$1" == produce ]]; then
  output="$RUNNER_TEMP/softory-evidence-v2-out"
  mkdir -- "$output"
  # stdout alone becomes a raw JSON text file: no directory/archive is uploaded.
  node --permission --allow-fs-read="$dir" "$dir/produce.mjs" --checkout "$checkout_sha" >"$output/evidence.json"
  [[ -f "$output/evidence.json" && ! -L "$output/evidence.json" ]]
  (( $(wc -c < "$output/evidence.json") <= 4096 ))
  exit 0
fi

input="$RUNNER_TEMP/softory-evidence-v2-in"
[[ -d "$input" && ! -L "$input" ]]
shopt -s nullglob dotglob
entries=("$input"/*)
[[ ${#entries[@]} == 1 && "${entries[0]}" == "$input/evidence.json" ]]
file="$input/evidence.json"
[[ -f "$file" && ! -L "$file" ]]
(( $(wc -c < "$file") <= 4096 ))
original="$(sha256sum -- "$file")"
# Verify the Node permission model without attempting a write.
node --permission --allow-fs-read="$dir" -e \
  'if (!process.permission || process.permission.has("fs.write", process.argv[1])) process.exitCode = 2;' "$file"
node --permission --allow-fs-read="$dir" "$dir/check.mjs" --checkout "$checkout_sha" <"$file"

# Negative control on a separate temporary file. Recalculate its content digest;
# the independent fixed baseline must still reject the forged text.
tampered="$(mktemp "$RUNNER_TEMP/softory-evidence-tampered.XXXXXXXX")"
trap 'rm -f -- "$tampered"' EXIT
python3 - "$file" >"$tampered" <<'PY'
import hashlib
import json
import sys
from pathlib import Path
document = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
document["change"] = "status=forged\n"
document["digest"] = hashlib.sha256(document["change"].encode()).hexdigest()
print(json.dumps(document, separators=(",", ":")))
PY
set +e
result="$(node --permission --allow-fs-read="$dir" "$dir/check.mjs" --checkout "$checkout_sha" <"$tampered" 2>&1)"
code=$?
set -e
[[ "$code" == 2 && "$result" == 'Synthetic evidence rejected: checks' ]]
[[ "$(sha256sum -- "$file")" == "$original" ]]
printf '%s\n' 'Separate job fixture: raw artifact validated, tampered rehashed copy rejected, original unchanged; operational=false.'

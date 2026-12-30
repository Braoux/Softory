#!/usr/bin/env bash
# One raw, bounded fixture-only artifact. Never extract or execute its content.
set -euo pipefail
umask 077
dir=experiments/git-artifact-evidence
[[ $# == 1 && ( "$1" == produce || "$1" == verify ) ]]
[[ "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${RUNNER_OS:-}" == Linux && $EUID -ne 0 ]]
[[ -d "${RUNNER_TEMP:?}" && ! -L "$RUNNER_TEMP" ]]
unset PYTHONPATH PYTHONHOME PYTHONSTARTUP
export PYTHONNOUSERSITE=1
if [[ "$1" == produce ]]; then
  output="$RUNNER_TEMP/softory-git-evidence-out"
  mkdir -- "$output"
  python3 -B "$dir/test_evidence.py" -v
  python3 -B "$dir/evidence.py" produce >"$output/evidence.json"
  [[ -f "$output/evidence.json" && ! -L "$output/evidence.json" ]]
  bytes=$(wc -c <"$output/evidence.json")
  (( bytes > 0 && bytes <= 16384 ))
  printf 'Git fixture producer bytes=%s SHA256=' "$bytes"
  sha256sum -- "$output/evidence.json" | cut -d ' ' -f1
  exit 0
fi
input="$RUNNER_TEMP/softory-git-evidence-in"
[[ -d "$input" && ! -L "$input" ]]
shopt -s nullglob dotglob
entries=("$input"/*)
[[ ${#entries[@]} == 1 && "${entries[0]}" == "$input/evidence.json" ]]
file="$input/evidence.json"
[[ -f "$file" && ! -L "$file" ]]
bytes=$(wc -c <"$file")
(( bytes > 0 && bytes <= 16384 ))
original="$(sha256sum -- "$file")"
printf 'Git fixture verifier bytes=%s SHA256=%s\n' "$bytes" "${original%% *}"
python3 -B "$dir/evidence.py" verify <"$file"
python3 -B "$dir/evidence.py" negatives <"$file"
[[ "$(sha256sum -- "$file")" == "$original" ]]
echo 'Independent reconstruction and negative controls completed; original raw artifact unchanged.'

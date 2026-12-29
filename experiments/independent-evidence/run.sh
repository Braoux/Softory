#!/usr/bin/env bash
# Read-only Git checkout measurement and two independent processes on the fixture.
set -euo pipefail
dir=experiments/independent-evidence
test -z "$(git status --porcelain --untracked-files=all -- "$dir")"
checkout_sha="$(git rev-parse --verify HEAD)"
[[ "$checkout_sha" =~ ^[0-9a-f]{40}$ ]]
printf 'Checkout de fixture: %s\n' "$checkout_sha"
node --version
node --permission --allow-fs-read="$dir" "$dir/produce.mjs" --checkout "$checkout_sha" |
  node --permission --allow-fs-read="$dir" "$dir/check.mjs" --checkout "$checkout_sha"
node --permission --allow-fs-read="$dir" "$dir/verify.test.mjs"

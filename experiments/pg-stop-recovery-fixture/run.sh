#!/usr/bin/env bash
# Private disposable PostgreSQL16 cluster, local peer socket only.
set -euo pipefail
umask 077
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
bin=/usr/lib/postgresql/16/bin
for tool in initdb pg_ctl psql; do
  [[ -x "$bin/$tool" ]] || { echo 'PG16 fixture prerequisite absent'; exit 2; }
done
[[ "$(id -u)" -ne 0 ]] || { echo 'Ordinary user required'; exit 2; }
run=$(mktemp -d /tmp/softory-pgstop.XXXXXXXX)
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -f "$run/data/postmaster.pid" ]]; then
    if ! env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C "$bin/pg_ctl" -D "$run/data" -m fast -w -t 10 stop; then
      echo 'Private cluster stop refused; retain scratch'
      exit 2
    fi
  fi
  rm -rf -- "$run"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$run/socket"
account=$(id -un)
env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C "$bin/initdb" -D "$run/data" --locale=C --encoding=UTF8 --auth-local=peer --auth-host=reject --username="$account" >"$run/init.log"
env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C "$bin/pg_ctl" -D "$run/data" -l "$run/server.log" -w -t 15 \
  -o "-c listen_addresses='' -c unix_socket_directories='$run/socket' -c unix_socket_permissions=0700 -c statement_timeout=6000 -c idle_in_transaction_session_timeout=6000" start
# Confirm actual endpoint and durability settings rather than infer from command.
settings=$(env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C PGCONNECT_TIMEOUT=3 "$bin/psql" -X -w -qAt -h "$run/socket" -U "$account" -d postgres -v ON_ERROR_STOP=1 -c "SELECT current_setting('server_version_num')::int BETWEEN 160000 AND 169999 AND current_setting('listen_addresses')='' AND current_setting('fsync')='on' AND current_setting('synchronous_commit')='on' AND current_setting('full_page_writes')='on' AND inet_server_addr() IS NULL")
[[ "$settings" == t ]]
env -i PATH=/usr/bin:/bin LC_ALL=C "HOME=$run" "SOFTORY_PG_FIXTURE_SOCKET=$run/socket" "SOFTORY_PG_FIXTURE_USER=$account" python3 -B -m unittest discover -s "$here" -v
echo 'PostgreSQL local client / AF_UNIX stop boundary fixture PASS; external effects and VM untested.'

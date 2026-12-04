#!/bin/sh
set -eu
# Executado no host Linux da loja. Destino /archive é o disco externo montado no PostgreSQL.
container="${FECHO_PG_CONTAINER:-fecho-loja-postgres-1}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)-$$"
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
docker exec "$container" sh -eu -c 'mkdir -p /archive/base; chown postgres:postgres /archive/base'
docker exec -i --user postgres "$container" sh -s -- "$stamp" "${FECHO_PG_USER:-fecho}" < "$script_dir/base-backup-container.sh"
printf 'Backup base criado em /archive/base/%s. Preserve a cadeia WAL desde este ponto.\n' "$stamp"

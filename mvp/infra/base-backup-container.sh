#!/bin/sh
# Executado como postgres, com /archive/base previamente provisionado.
set -eu
backup_id=$1
username=${2:-fecho}
case "$backup_id" in ''|.|..|*[!a-zA-Z0-9_.-]*) exit 64 ;; esac
case "$username" in ''|*[!a-zA-Z0-9_]*) exit 64 ;; esac
root=/archive/base
test -d "$root"
final="$root/$backup_id"
lock="$root/.lock-$backup_id"
mkdir "$lock"
trap 'rmdir -- "$lock"' EXIT HUP INT TERM
test ! -e "$final"
partial=$(mktemp -d "$root/.partial-$backup_id.XXXXXX")
# Uma falha preserva o parcial para diagnóstico e nunca publica o diretório final.
pg_basebackup -U "$username" -w -D "$partial" -Ft -z -X stream -c fast --manifest-checksums=SHA256
test -s "$partial/base.tar.gz"
test -s "$partial/pg_wal.tar.gz"
test -s "$partial/backup_manifest"
(
  cd "$partial"
  sha256sum base.tar.gz pg_wal.tar.gz backup_manifest > SHA256SUMS
  sync -f .
)
mv -- "$partial" "$final"
sync -f "$root"
printf '%s\n' "$final"

#!/bin/sh
# /archive somente leitura; /var/lib/postgresql/data deve ser um volume NOVO.
set -eu
backup_id=$1
target_kind=$2
target_value=$3
case "$backup_id" in ''|.|..|*[!a-zA-Z0-9_.-]*) exit 64 ;; esac
case "$target_kind" in name|time) ;; *) exit 64 ;; esac
case "$target_value" in ''|*[!a-zA-Z0-9_.:+-]*) exit 64 ;; esac
data=/var/lib/postgresql/data
test -d "$data"
test -z "$(find "$data" -mindepth 1 -maxdepth 1 -print -quit)"
base="/archive/base/$backup_id"
test -s "$base/SHA256SUMS"
test -s "$base/backup_manifest"
# Não aceita nomes arbitrários no manifesto de transporte.
test "$(wc -l < "$base/SHA256SUMS")" -eq 3
grep -Eq '^[0-9a-f]{64}  base.tar.gz$' "$base/SHA256SUMS"
grep -Eq '^[0-9a-f]{64}  pg_wal.tar.gz$' "$base/SHA256SUMS"
grep -Eq '^[0-9a-f]{64}  backup_manifest$' "$base/SHA256SUMS"
(cd "$base" && sha256sum -c SHA256SUMS)
for archive in base pg_wal; do
  tar -tzf "$base/$archive.tar.gz" > "/tmp/$archive.entries"
  if grep -Eq '(^/|(^|/)\.\.(/|$))' "/tmp/$archive.entries"; then exit 65; fi
done
tar --no-same-owner -xzf "$base/base.tar.gz" -C "$data"
test "$(cat "$data/PG_VERSION")" = 17
test -z "$(find "$data/pg_tblspc" -mindepth 1 -print -quit)"
mkdir -p "$data/pg_wal"
test ! -L "$data/pg_wal"
tar --no-same-owner -xzf "$base/pg_wal.tar.gz" -C "$data/pg_wal"
cp -- "$base/backup_manifest" "$data/backup_manifest"
pg_verifybackup "$data"
cat >> "$data/postgresql.auto.conf" <<'SETTINGS'
archive_mode = 'off'
primary_conninfo = ''
primary_slot_name = ''
restore_command = 'cp /archive/%f %p'
recovery_target_action = 'pause'
recovery_target_timeline = 'current'
hot_standby = 'on'
recovery_target = ''
recovery_target_name = ''
recovery_target_time = ''
recovery_target_xid = ''
recovery_target_lsn = ''
SETTINGS
if test "$target_kind" = name; then
  printf "recovery_target_name = '%s'\n" "$target_value" >> "$data/postgresql.auto.conf"
else
  printf "recovery_target_time = '%s'\n" "$target_value" >> "$data/postgresql.auto.conf"
fi
touch "$data/recovery.signal"
chmod 700 "$data"
chown -R postgres:postgres "$data"
printf 'Backup verificado; recuperação preparada e configurada para pausar no alvo.\n'

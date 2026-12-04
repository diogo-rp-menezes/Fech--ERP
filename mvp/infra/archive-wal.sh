#!/bin/sh
# Publica um segmento completo sem sobrescrever um arquivo divergente.
set -eu
source_file=$1
name=$2
archive=${FECHO_WAL_ARCHIVE:-/archive}
printf '%s\n' "$name" | grep -Eq '^([0-9A-F]{24}(\.[0-9A-F]{8}\.backup)?|[0-9A-F]{8}\.history)$' || exit 64
test -f "$source_file"
test -d "$archive"
destination="$archive/$name"
if test -e "$destination"; then
  cmp -s "$source_file" "$destination" || exit 65
  sync -f "$destination"
  exit 0
fi
partial=$(mktemp "$archive/.partial-$name.XXXXXX")
trap 'rm -f -- "$partial"' EXIT HUP INT TERM
cp -- "$source_file" "$partial"
sync -f "$partial"
# Hard link no mesmo filesystem: publicação atômica, sem substituir um concorrente.
if ! ln -- "$partial" "$destination" 2>/dev/null; then
  cmp -s "$source_file" "$destination" || exit 65
fi
sync -f "$archive"

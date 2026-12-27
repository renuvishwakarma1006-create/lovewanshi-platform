#!/usr/bin/env bash
# Encrypted copy of one Supabase database. It only reads. Guide: docs/FREE_BACKUP_GUIDE.md
#
#   DB_URL            connection string ("Session pooler") with the database password
#   BACKUP_PASSWORD   password for the encrypted file (16 characters or more)
#   SITE_URL          optional, https://<project>.supabase.co: also saves the public photos
#   OUT               optional, folder for the result (default: the current one)
#   PGBIN             optional, folder of pg_dump (must not be older than the database)
#
# The unencrypted files stay in a private temporary folder and are deleted at the end, also after an error.
set -euo pipefail
umask 077
: "${DB_URL:?DB_URL is not set}" "${BACKUP_PASSWORD:?BACKUP_PASSWORD is not set}"
[ "${#BACKUP_PASSWORD}" -ge 16 ] || { echo "BACKUP_PASSWORD must have 16 characters or more" >&2; exit 2; }
OUT="$(cd "${OUT:-.}" && pwd)"; BIN="${PGBIN:+$PGBIN/}"
export PGCONNECT_TIMEOUT=20
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir "$T/copy"; cd "$T/copy"
sql() { "${BIN}psql" "$DB_URL" -X -q -At -v ON_ERROR_STOP=1 -c 'set default_transaction_read_only = on' -c "$1"; }

# 1. business tables, rules and functions; 2. sign-in accounts and the list of files
"${BIN}pg_dump" "$DB_URL" -Fc --no-owner -n public -n private -n supabase_migrations -f database.dump
"${BIN}pg_dump" "$DB_URL" -Fc --no-owner --data-only -t auth.users -t auth.identities -t storage.buckets -t storage.objects -f accounts.dump
# 3. scheduled jobs and row counts, to compare after a restore
sql "copy (select * from cron.job) to stdout csv header" > jobs.csv 2>/dev/null || echo "not readable" > jobs.csv
sql "select format('select %L || '' '' || count(*) from %I.%I', schemaname || '.' || tablename, schemaname, tablename) from pg_tables where schemaname in ('public', 'private') order by 1" \
  | while IFS= read -r q; do sql "$q"; done > rows.txt
# 4. public photos
if [ -n "${SITE_URL:-}" ]; then
  sql "select o.bucket_id || '/' || o.name from storage.objects o join storage.buckets b on b.id = o.bucket_id where b.public order by 1" | while IFS= read -r f; do
    case "$f" in *..*|/*) continue ;; esac
    mkdir -p "photos/$(dirname "$f")"
    curl -fsS --retry 3 --max-time 60 -o "photos/$f" "${SITE_URL%/}/storage/v1/object/public/${f// /%20}" || echo "$f" >> photos-missing.txt
  done
fi

# the copy must be readable and contain the tables before it counts as a backup
[ "$("${BIN}pg_restore" -l database.dump | grep -c 'TABLE DATA')" -gt 0 ] || { echo "The copy contains no tables" >&2; exit 1; }
"${BIN}pg_restore" -l accounts.dump > /dev/null
[ -s rows.txt ] || { echo "The row counts are missing" >&2; exit 1; }

NAME="backup-$(date -u +%Y%m%d-%H%M).tar.gz.gpg"
tar czf "$T/copy.tar.gz" .
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 -o "$OUT/$NAME" "$T/copy.tar.gz" 3<<<"$BACKUP_PASSWORD"
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$OUT/$NAME" 3<<<"$BACKUP_PASSWORD" | cmp - "$T/copy.tar.gz"
[ ! -f photos-missing.txt ] || echo "Photos that could not be saved: $(wc -l < photos-missing.txt)"
echo "Saved and checked: $NAME ($(du -h "$OUT/$NAME" | cut -f1), $(wc -l < rows.txt) tables)"

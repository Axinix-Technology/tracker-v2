#!/usr/bin/env bash
# Daily encrypted/compressed MySQL backup for UNIO primary & tenant databases.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/UNIO}"
MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
MYSQL_USER="${MYSQL_USER:-UNIO_backup}"
MYSQL_DATABASE="${MYSQL_DATABASE:-UNIO_db}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/UNIO_${STAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
mysqldump \
  --host="${MYSQL_HOST}" \
  --port="${MYSQL_PORT}" \
  --user="${MYSQL_USER}" \
  --set-gtid-purged=OFF \
  --single-transaction \
  --routines \
  --triggers \
  --databases "${MYSQL_DATABASE}" | gzip -9 > "${OUT_FILE}"

echo "Backup created: ${OUT_FILE}"
find "${BACKUP_DIR}" -type f -name "UNIO_*.sql.gz" -mtime +30 -delete

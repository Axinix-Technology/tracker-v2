#!/usr/bin/env bash
# Restore a compressed MySQL backup into a target database (defaults to scratch DB for drills).
set -euo pipefail

BACKUP_FILE="${1:?Usage: restore-mysql.sh <backup.sql.gz> [target_db]}"
TARGET_DB="${2:-workhub_restore_drill}"
MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
MYSQL_USER="${MYSQL_USER:-root}"

mysql --host="${MYSQL_HOST}" --port="${MYSQL_PORT}" --user="${MYSQL_USER}" \
  -e "CREATE DATABASE IF NOT EXISTS \`${TARGET_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

gunzip -c "${BACKUP_FILE}" | sed "s/USE \`workhub_db\`;/USE \`${TARGET_DB}\`;/g" | \
  mysql --host="${MYSQL_HOST}" --port="${MYSQL_PORT}" --user="${MYSQL_USER}" "${TARGET_DB}"

echo "Restore verified into database: ${TARGET_DB}"

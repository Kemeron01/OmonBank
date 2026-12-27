#!/usr/bin/env bash
# Сохраняет копию базы и удаляет копии старше 14 дней. На сервере запускается каждую ночь.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077

dir=${BACKUP_DIR:-/var/backups/omonbank}
mkdir -p "$dir"
file=$dir/omon_bank-$(date -u +%Y%m%d-%H%M%S).sql.gz

# Пока копия не готова, у неё другое имя: оборванная копия не выглядит как целая.
trap 'rm -f "$file.part"' EXIT
# shellcheck disable=SC2016 # пароль подставляется внутри контейнера
docker compose exec -T mysql sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --routines --triggers --no-tablespaces --set-gtid-purged=OFF --databases omon_bank' \
  | gzip > "$file.part"
gzip -t "$file.part"
mv "$file.part" "$file"
find "$dir" -name 'omon_bank-*.sql.gz' -mtime +14 -delete
echo "Копия готова: $file"

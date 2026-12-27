#!/usr/bin/env bash
# Заменяет базу копией: restore.sh /var/backups/omonbank/omon_bank-....sql.gz
# Все данные, которые появились после этой копии, будут потеряны.
set -euo pipefail
file=$(realpath "${1:?Укажите файл копии}")
cd "$(dirname "$0")/.."
gzip -t "$file"

read -rp "База будет заменена копией $(basename "$file"). Напишите yes: " answer
[[ $answer == yes ]] || exit 1

# shellcheck disable=SC2016 # пароль подставляется внутри контейнера
root='MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot'
docker compose stop backend
docker compose exec -T mysql sh -c "$root -e 'DROP DATABASE IF EXISTS omon_bank'"
gunzip -c "$file" | docker compose exec -T mysql sh -c "$root"
docker compose up -d --wait backend
echo "База восстановлена."

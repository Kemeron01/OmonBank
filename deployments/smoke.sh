#!/usr/bin/env bash
# Проверяет запущенный сайт: smoke.sh https://example.com
set -euo pipefail
url=${1:?Укажите адрес сайта}

expect() { # expect STATUS PATH TEXT
  local body status
  body=$(curl -sS --max-time 10 -w '\n%{http_code}' "$url$2")
  status=${body##*$'\n'}
  if [[ $status != "$1" || $body != *"$3"* ]]; then
    echo "Ошибка: $2 вернул $status, ожидался $1 и текст: $3" >&2
    exit 1
  fi
  echo "OK $1 $2"
}

expect 200 / 'id="root"'
expect 200 /staff/loans/1 'id="root"'
expect 404 /assets/nothing.js ''
expect 401 /api/auth/session unauthorized
expect 404 /api/nothing not_found

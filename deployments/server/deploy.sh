#!/usr/bin/env bash
# Ставит на сервер версию из ветки staging: deploy.sh [полный номер коммита]
# GitHub запускает его через SSH ключом, который больше ничего не может.
set -euo pipefail

branch=staging

start() {
  docker compose -f deployments/compose.yaml up -d --build --remove-orphans --wait --wait-timeout 300
}

main() {
  cd "$(dirname "$(readlink -f "$0")")/../.."

  exec 9> .git/deploy.lock
  flock -w 900 9 || { echo "Другой деплой ещё не закончился." >&2; exit 1; }

  git fetch --quiet origin "$branch"
  local wanted=${1:-${SSH_ORIGINAL_COMMAND:-$(git rev-parse "origin/$branch")}}
  # Номера коммитов в этом репозитории из 64 символов (SHA-256).
  if [[ ! $wanted =~ ^[0-9a-f]{64}$ ]] || ! git merge-base --is-ancestor "$wanted" "origin/$branch"; then
    echo "Такого коммита нет в ветке $branch." >&2
    exit 1
  fi

  local before
  before=$(git rev-parse HEAD)
  if [[ -n $(docker compose -f deployments/compose.yaml ps -q --status running mysql) ]]; then
    deployments/server/backup.sh
  fi

  # Таблицы создаются только в пустой базе, новые файлы сами не выполняются.
  if ! git diff --quiet "$before" "$wanted" -- migrations/; then
    echo "::warning::Изменились migrations/. Выполните новые файлы в базе вручную, см. deployments/README.md"
  fi

  git checkout --quiet --detach "$wanted"
  if ! start; then
    docker compose -f deployments/compose.yaml logs --tail 40 backend web >&2 || true
    if [[ $before != "$wanted" ]]; then
      echo "Новая версия не запустилась, возвращаю ${before:0:7}." >&2
      git checkout --quiet --detach "$before"
      start
    fi
    exit 1
  fi
  docker image prune -f > /dev/null
  echo "Работает версия ${wanted:0:7}."
}

# Файл может измениться во время git checkout, поэтому сначала он читается целиком.
main "$@"
exit

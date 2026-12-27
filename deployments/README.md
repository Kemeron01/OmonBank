# Запуск OmonBank на сервере

Один сервер и один домен. На сервере работают три контейнера:

| Контейнер | Что делает |
|---|---|
| `web` | Caddy: HTTPS, страницы React, передаёт `/api` в backend |
| `backend` | API на Go |
| `mysql` | База. Из интернета закрыта |

На сервер ставится ветка `staging`.

## Первый запуск

Нужны: сервер с Ubuntu 24.04 (2 vCPU, 4 ГБ памяти), вход на него как `root` по SSH-ключу и домен с DNS-записью `A` на IP сервера. Записи `AAAA` быть не должно, если у сервера нет IPv6.

Во всех командах замените `ДОМЕН`, `IP` и `EMAIL` своими.

На AWS вместо `root` пользователь `ubuntu`, а команды на сервере начинаются с `sudo`, например `ssh ubuntu@IP "sudo bash setup.sh ..."`.

1. Проверить, что домен уже показывает на сервер, должен появиться его IP:

   ```bash
   dig +short ДОМЕН
   ```

2. На своём компьютере создать отдельный ключ для деплоя, без пароля:

   ```bash
   ssh-keygen -t ed25519 -N '' -C omonbank-deploy -f ~/.ssh/omonbank_deploy
   ```

3. Из корня репозитория скопировать скрипт на сервер и запустить:

   ```bash
   scp deployments/server/setup.sh root@IP:
   ```

   ```bash
   ssh root@IP "bash setup.sh ДОМЕН EMAIL '$(cat ~/.ssh/omonbank_deploy.pub)'"
   ```

   Скрипт ставит Docker, включает файрвол и ночные копии базы, создаёт случайные пароли и запускает сайт. Его можно запускать повторно: пароли и данные останутся.

4. Посмотреть пароль администратора. Он есть только на сервере:

   ```bash
   ssh root@IP grep ADMIN_PASSWORD /opt/omonbank/deployments/.env
   ```

5. Проверить сайт:

   ```bash
   deployments/smoke.sh https://ДОМЕН
   ```

## Автоматический деплой

После настройки каждый push в `staging` с зелёными проверками сам обновляет сайт. Пока переменной `DEPLOY_DOMAIN` нет, GitHub пропускает эту часть.

```bash
gh secret set DEPLOY_SSH_KEY < ~/.ssh/omonbank_deploy
```

```bash
ssh-keyscan -t ed25519 ДОМЕН | gh secret set DEPLOY_KNOWN_HOSTS
```

```bash
gh variable set DEPLOY_DOMAIN --body ДОМЕН
```

Перед обновлением сохраняется копия базы. Если новая версия не запустилась, возвращается прежняя. Ключ деплоя умеет только запускать деплой коммитов из `staging`.

## Команды на сервере

Все из папки `/opt/omonbank`, пользователь `root`.

| Задача | Команда |
|---|---|
| Что запущено | `docker compose -f deployments/compose.yaml ps` |
| Логи backend | `docker compose -f deployments/compose.yaml logs -f --tail 100 backend` |
| Обновить вручную | `sudo -u deploy deployments/server/deploy.sh` |
| Вернуть старую версию | `sudo -u deploy deployments/server/deploy.sh ПОЛНЫЙ_НОМЕР_КОММИТА` |
| Копия базы сейчас | `sudo -u deploy deployments/server/backup.sh` |
| Восстановить из копии | `sudo -u deploy deployments/server/restore.sh /var/backups/omonbank/ФАЙЛ.sql.gz` |

Копии хранятся 14 дней на этом же сервере. Если пропадёт сам сервер, пропадут и они, поэтому важную копию скачайте к себе.

## Изменение таблиц

`migrations/001_init.sql` выполняется один раз, в пустой базе. Новый файл из `migrations/` на работающем сервере нужно выполнить вручную, до обновления кода:

```bash
docker compose -f deployments/compose.yaml exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot omon_bank' < migrations/ФАЙЛ.sql
```

## На своём компьютере

```bash
cp deployments/.env.example deployments/.env
```

Впишите в него пароли, затем:

```bash
docker compose -f deployments/compose.yaml up -d --build --wait
```

Сайт откроется на http://localhost:8088. Остановить вместе с удалением данных: `docker compose -f deployments/compose.yaml down -v`.

# OmonBank Backend

Go 1.25, стандартный `net/http`. Контракт API: [`api/openapi.yaml`](../api/openapi.yaml), правила: [`api/README.md`](../api/README.md).

## Запуск

Команды из корня репозитория:

```bash
COOKIE_SECURE=false ADMIN_EMAIL=admin@omonbank.example ADMIN_PASSWORD=change-me-please go run ./src/cmd/omonbank
```

```bash
go test -race ./...
```

Все настройки описаны в [`configs/.env.example`](../configs/.env.example).

## Структура

- `cmd/omonbank/`: запуск сервера
- `internal/app/`: сборка модулей и маршруты, здесь же тесты через HTTP
- `internal/config/`: настройки
- `internal/modules/`: департаменты банка, по пакету на каждый
- `internal/platform/`: общее: ошибки, JSON, даты, доступ
- `internal/storage/memory/`: временное хранилище в памяти

## Где подключать базу данных

Сейчас данные хранятся в памяти и пропадают при перезапуске. Модули не знают, откуда берутся данные: они видят только интерфейс `Repository`. Все места подключения помечены комментарием `DB:`.

```bash
grep -rn "DB:" src
```

1. Создать пакет `internal/storage/mysql` с функцией `New(db) app.Storage`, как в `storage/memory/storage.go`.
2. Реализовать методы всех `Repository` и `store.Transactor`. Подсказки к запросам стоят над методами.
3. В `cmd/omonbank/main.go` заменить `memory.New()` на `mysql.New(db)`.

Код модулей менять не нужно, а тесты из `internal/app` проверят и вашу реализацию.

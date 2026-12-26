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

## Что готово

Все endpoints контракта, кроме `POST /staff/nl2sql`. Правила банка взяты из SER315 Phase 1: двойная запись, KYC/KYB, проверка по спискам, задержка подозрительных операций, спред, одобрение курса CFO, график кредита.

При первом запуске создаются: департаменты, первый администратор, валюты, спред 0.5%, курсы, два списка (Sanctions, PEP), два правила мониторинга и два кредитных тарифа.

## Где подключать базу данных

Сейчас данные хранятся в памяти и пропадают при перезапуске. Модули не знают, откуда берутся данные: они видят только интерфейс `Repository`. Все места подключения помечены комментарием `DB:`.

```bash
grep -rn "DB:" src
```

1. `internal/config/config.go`: добавить адрес базы.
2. Создать пакет `internal/storage/mysql` с функцией `New(db) app.Storage`, как в `storage/memory/storage.go`.
3. Реализовать `store.Transactor` и все `Repository`. Подсказки к запросам стоят над методами.
4. В `cmd/omonbank/main.go` заменить `memory.New()` на `mysql.New(db)`.
5. В `internal/app/harness_test.go` заменить `memory.New()` на хранилище с пустой тестовой базой: все тесты проверят и вашу реализацию.

Код модулей менять не нужно.

| Интерфейс | Файл в `internal/` | Таблицы | Колонки, которых нет в ERD |
|---|---|---|---|
| `store.Transactor` | `platform/store/store.go` | | |
| `auth.Repository` | `modules/auth/auth.go` | `user_account`, `session` | обе таблицы технические |
| `idem.Repository` | `platform/idem/idem.go` | `idempotency_key` | таблица техническая |
| `staff.Repository` | `modules/staff/employee.go` | `employee`, `department`, `department_location` | `department.code` |
| `onboarding.CustomerRepository` | `modules/onboarding/customer.go` | `customer`, `individual`, `corporate`, `customer_phone`, `corporate_owner` | |
| `onboarding.ApplicationRepository` | `modules/onboarding/application.go` | `identity_document`, `registration_application`, `verification_record` | |
| `compliance.Repository` | `modules/compliance/compliance.go` | `watchlist`, `screens`, `compliance_check` | |
| `corebank.Repository` | `modules/corebank/model.go` | `account`, `transaction`, `ledger_entry` | `transaction.account_no`; у счетов банка `account.customer_id` = NULL |
| `treasury.Repository` | `modules/treasury/service.go` | `currency`, `exchange_rate`, `spread_configuration` | `exchange_rate.status`, `entered_by` |
| `payments.Repository` | `modules/payments/payments.go` | `payment_instruction` | `to_account_no`, `type`, `bank_name`, `transaction_id`, `created_at` |
| `monitoring.Repository` | `modules/monitoring/monitoring.go` | `monitoring_rule`, `fraud_alert`, `investigation_case` | |
| `cards.Repository` | `modules/cards/model.go` | `card`, `card_limit`, `card_status_record`, `card_request` | `card.last_digits`; `card_request.account_no`, `card_type`, `form`, `replaces_card_id`; `card_status_record.by_bank` |
| `loans.Repository` | `modules/loans/model.go` | `loan_tariff`, `loan_application`, `loan`, `installment`, `covers`, `delinquency_case` | `loan_tariff.currency_code`; `loan_application.account_no`; `delinquency_case.closed_at`; части суммы в `installment` |

Три правила, от которых зависят деньги:

- **Транзакции.** `InTx` кладёт `*sql.Tx` в `ctx`, и каждый метод берёт её оттуда. Иначе списание и зачисление могут сохраниться не вместе.
- **Блокировка.** Внутри транзакции счёт читается через `SELECT ... FOR UPDATE`. Иначе два платежа одновременно потратят одни и те же деньги.
- **Суммы.** `BIGINT` в наименьшей единице валюты, не `FLOAT`.

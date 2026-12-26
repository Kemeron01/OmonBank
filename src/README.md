# OmonBank Backend

Go 1.25, стандартный `net/http`. Контракт API: [`api/openapi.yaml`](../api/openapi.yaml), правила: [`api/README.md`](../api/README.md).

## Запуск

1. Создать базу и таблицы: выполнить [`migrations/001_init.sql`](../migrations/001_init.sql) в DataGrip или в терминале:

   ```bash
   mysql -u root -p < migrations/001_init.sql
   ```

2. Создать пользователя для сервера, пароль придумать свой:

   ```sql
   CREATE USER 'omon'@'localhost' IDENTIFIED BY 'PASSWORD';
   GRANT ALL PRIVILEGES ON omon_bank.* TO 'omon'@'localhost';
   ```

3. Скопировать настройки и вписать пароли в `.env`:

   ```bash
   cp configs/.env.example .env
   ```

4. Запустить из корня репозитория:

   ```bash
   set -a; source .env; set +a; go run ./src/cmd/omonbank
   ```

Без MySQL сервер тоже работает: оставьте `DATABASE_DSN` пустым, и данные будут в памяти до перезапуска.

## Тесты

```bash
go test -race ./...
```

Те же тесты на настоящей MySQL. Каждый тест создаёт свою базу `omon_test_...` и удаляет её, база `omon_bank` не затрагивается. Пользователь должен иметь право создавать базы:

```bash
TEST_DATABASE_DSN='root:PASSWORD@tcp(127.0.0.1:3306)/' go test -race -count=1 ./src/internal/app
```

## Структура

- `cmd/omonbank/`: запуск сервера
- `internal/app/`: сборка модулей и маршруты, здесь же тесты через HTTP
- `internal/config/`: настройки
- `internal/modules/`: департаменты банка, по пакету на каждый
- `internal/platform/`: общее: ошибки, JSON, даты, доступ
- `internal/storage/mysql/`: хранилище в MySQL, весь SQL находится здесь
- `internal/storage/memory/`: хранилище в памяти для запуска без базы

## Что готово

Все endpoints контракта, кроме `POST /staff/nl2sql`. Правила банка взяты из SER315 Phase 1: двойная запись, KYC/KYB, проверка по спискам, задержка подозрительных операций, спред, одобрение курса CFO, график кредита.

При первом запуске создаются: департаменты, первый администратор, валюты, спред 0.5%, курсы, два списка (Sanctions, PEP), два правила мониторинга и два кредитных тарифа.

## База данных

Модули не пишут SQL: они видят только интерфейс `Repository`. Его реализует пакет `internal/storage/mysql`, по файлу на модуль. Комментарии `DB:` над методами говорят, о чём реализация обязана позаботиться.

Таблицы создаёт [`migrations/001_init.sql`](../migrations/001_init.sql). Имена колонок там подробнее, чем в JSON: `account_status`, а не `status`.

| Интерфейс | Файл в `internal/` | Таблицы | Колонки, которых нет в ERD |
|---|---|---|---|
| `store.Transactor` | `platform/store/store.go` | | |
| `auth.Repository` | `modules/auth/auth.go` | `user_account`, `session` | обе таблицы технические |
| `idem.Repository` | `platform/idem/idem.go` | `idempotency_key` | таблица техническая |
| `staff.Repository` | `modules/staff/employee.go` | `employee`, `department`, `department_location` | `department_code` |
| `onboarding.CustomerRepository` | `modules/onboarding/customer.go` | `customer`, `individual`, `corporate`, `customer_phone`, `corporate_owner` | |
| `onboarding.ApplicationRepository` | `modules/onboarding/application.go` | `identity_document`, `registration_application`, `verification_record` | |
| `compliance.Repository` | `modules/compliance/compliance.go` | `watchlist`, `screens`, `compliance_check` | |
| `corebank.Repository` | `modules/corebank/model.go` | `account`, `transaction`, `ledger_entry` | `transaction.account_no`; у счетов банка `account.customer_id` = NULL |
| `treasury.Repository` | `modules/treasury/service.go` | `currency`, `exchange_rate`, `spread_configuration` | `rate_status`, `entered_by` |
| `payments.Repository` | `modules/payments/payments.go` | `payment_instruction` | `to_account_no`, `payment_type`, `bank_name`, `created_at`; `transaction_id` через JOIN |
| `monitoring.Repository` | `modules/monitoring/monitoring.go` | `monitoring_rule`, `fraud_alert`, `investigation_case` | |
| `cards.Repository` | `modules/cards/model.go` | `card`, `card_limit`, `card_status_record`, `card_request` | `card.last_digits`; `card_request.account_no`, `card_type`, `card_form`, `replaces_card_id`; `card_status_record.changed_by_bank` |
| `loans.Repository` | `modules/loans/model.go` | `loan_tariff`, `loan_application`, `loan`, `installment`, `covers`, `delinquency_case` | `loan_tariff.currency_code`; `loan_application.account_no`; `delinquency_case.closed_at`; части суммы в `installment` |

Правила, от которых зависят деньги:

- **Транзакции.** Всё, что должно сохраниться вместе, выполняется внутри `InTx`. Каждый запрос берёт соединение через `conn(ctx)`, иначе он выйдет из транзакции.
- **Блокировка.** Внутри транзакции счёт читается с `FOR UPDATE`, поэтому два платежа не потратят одни и те же деньги.
- **Повтор.** Если две транзакции ждут друг друга, MySQL останавливает одну, а `InTx` запускает её заново. Поэтому функция внутри `InTx` должна быть готова выполниться ещё раз.
- **Суммы.** `BIGINT` в наименьшей единице валюты.
- **Время.** UTC без долей секунды.

Чтобы изменить таблицы, добавьте новый файл `migrations/002_....sql`, а не правьте `001_init.sql`: он уже выполнен.

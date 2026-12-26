# API Omon Bank

Контракт между фронтом и бэкендом. Точные поля, типы и ошибки описаны в [`openapi.yaml`](openapi.yaml), здесь правила и список endpoints. Если что-то нужно изменить, сначала меняем `openapi.yaml`, потом код.

Посмотреть в удобном виде: откройте `openapi.yaml` на [editor.swagger.io](https://editor.swagger.io).

## Быстрый старт для фронта

Бэкенд ещё не готов, но работать можно с мок-сервером: он отвечает примерами из контракта.

```bash
npx @stoplight/prism-cli mock api/openapi.yaml -p 8080
```

Команда запускается из корня репозитория. Фронт (`npm run dev`) уже проксирует `/api` на порт 8080, менять ничего не нужно. Мок ничего не запоминает: ответ всегда один и тот же. Без входа он отвечает 401, поэтому сначала вызовите `POST /auth/login` с любыми email и паролем от 10 символов.

По умолчанию мок отвечает как клиенту. Чтобы получить сотрудника, добавьте к `/auth/login` или `/auth/session` заголовок `Prefer: example=employee`.

Типы для TypeScript (из папки `frontend`):

```bash
npx openapi-typescript ../api/openapi.yaml -o src/types/api.d.ts
```

```ts
import type { components } from '@/types/api'
import { apiFetch } from '@/lib/api'

type Account = components['schemas']['Account']
const accounts = await apiFetch<Account[]>('/me/accounts')
```

`apiFetch` сам добавляет `/api`, поэтому в коде и в таблицах ниже пути без него.

## Правила

- **Вход.** Сервер ставит cookie `session` (HttpOnly). Хранить токен не нужно, браузер отправляет cookie сам. При запуске приложения вызывайте `GET /auth/session`: 401 значит, что нужно показать страницу входа.
- **Две части приложения.** `kind: customer` видит кабинет (`/me/...`), `kind: employee` видит рабочее место (`/staff/...`). Разделы сотрудника зависят от `department`, а `admin` видит всё. Скрывать кнопки удобно, но доступ всё равно проверяет сервер (403).
- **Деньги.** Целые числа в наименьшей единице валюты: `1025` это 10.25. Делить на 100 только при показе.
- **Курсы и проценты.** Строки: `"12050.0000"`.
- **Даты.** `2026-12-26T09:30:00Z` (UTC) или `2026-12-26`.
- **Имена.** `snake_case`. ID всегда строки. `customerID` из ERD здесь `customer_id`.
- **Списки.** Длинные списки возвращают `{ "items": [...], "total": 57 }`, параметры `limit` (до 100, по умолчанию 20) и `offset`. Короткие возвращают просто массив.
- **Повтор платежа.** `POST /me/payments`, `POST /me/loans/{loan_id}/payments` и `POST /staff/accounts/{account_no}/deposits` требуют заголовок `Idempotency-Key` с новым UUID (`crypto.randomUUID()`). Если сеть оборвалась, повторите запрос с тем же ключом: деньги спишутся один раз.

## Ошибки

```json
{ "code": "validation_failed", "message": "Check the form.", "fields": { "amount": "Must be greater than 0." } }
```

| Код | Что делать на фронте |
|---|---|
| 400 | ошибка в самом запросе, исправить код |
| 401 | показать вход |
| 403 | показать «нет доступа» |
| 404 | показать «не найдено» |
| 409 | действие сейчас невозможно, показать `message` (например, `insufficient_funds`) |
| 422 | подсветить поля из `fields` |
| 429 | слишком много попыток, предложить подождать |
| 503 | внешний сервис недоступен, предложить ручной ввод |

В `apiFetch` тело ошибки лежит в `ApiError.body` как строка, его нужно разобрать через `JSON.parse`.

## Главные сценарии

**Новый клиент**
1. `POST /auth/register`: клиент создан, `customer_status` = `pending`.
2. `POST /me/documents`, затем `POST /me/registration-applications`.
3. Сотрудник: `verifications` → `screenings` → `risk-rating` → `compliance-check`.
4. После одобрения `customer_status` = `active`, и клиент может вызвать `POST /me/accounts`.

**Перевод**
1. `POST /me/payments/quote`, показать сумму получателя.
2. `POST /me/payments`, смотреть на `status`: `completed` готово, `held` на проверке, `failed` не прошёл.
3. Если `held`: аналитик открывает `investigation-case` и решает `release` или `block`.

**Кредит**
1. `GET /loan-tariffs` → `POST /me/loan-applications`.
2. Сотрудник: `POST /staff/loan-applications/{loan_application_id}/decision`.
3. `GET /me/loans/{loan_id}` показывает график, `POST /me/loans/{loan_id}/payments` гасит кредит.

## Endpoints

Этап показывает порядок работы: **1** вход, клиенты и счета, **2** переводы и мониторинг, **3** карты, кредиты и курсы.

### Вход

| Метод и путь | Что делает | Этап |
|---|---|---|
| `POST /auth/register` | регистрация клиента и сразу вход | 1 |
| `POST /auth/login` | вход клиента или сотрудника | 1 |
| `POST /auth/logout` | выход | 1 |
| `GET /auth/session` | кто вошёл | 1 |

### Клиент: профиль и регистрация

| Метод и путь | Что делает | Этап |
|---|---|---|
| `GET /me/profile` | мой профиль | 1 |
| `PATCH /me/profile` | изменить email, телефоны, адрес | 1 |
| `GET /me/documents` | мои документы | 1 |
| `POST /me/documents` | добавить документ | 1 |
| `GET /me/registration-applications` | мои заявки на регистрацию и их статус | 1 |
| `POST /me/registration-applications` | отправить данные на проверку | 1 |

### Клиент: счета

| Метод и путь | Что делает | Этап |
|---|---|---|
| `GET /me/accounts` | мои счета | 1 |
| `POST /me/accounts` | открыть счёт | 1 |
| `GET /me/accounts/{account_no}` | один счёт | 1 |
| `GET /me/accounts/{account_no}/transactions` | история операций, фильтры и страницы | 1 |

### Клиент: переводы

| Метод и путь | Что делает | Этап |
|---|---|---|
| `POST /me/payments/quote` | расчёт перевода: сколько получит получатель | 2 |
| `POST /me/payments` | отправить деньги | 2 |
| `GET /me/payments` | мои переводы | 2 |
| `GET /me/payments/{payment_id}` | один перевод | 2 |
| `POST /me/payments/{payment_id}/cancel` | отменить перевод | 2 |

### Клиент: карты

| Метод и путь | Что делает | Этап |
|---|---|---|
| `GET /me/cards` | мои карты | 3 |
| `GET /me/cards/{card_id}` | одна карта с лимитами | 3 |
| `POST /me/cards/{card_id}/status` | активировать, заморозить, разморозить, заблокировать | 3 |
| `GET /me/cards/{card_id}/status-history` | история статусов карты | 3 |
| `PUT /me/cards/{card_id}/limits/{limit_type}` | установить лимит | 3 |
| `GET /me/card-requests` | мои запросы на карту | 3 |
| `POST /me/card-requests` | запросить новую карту или замену | 3 |

### Клиент: кредиты

| Метод и путь | Что делает | Этап |
|---|---|---|
| `GET /me/loan-applications` | мои заявки на кредит | 3 |
| `POST /me/loan-applications` | подать заявку на кредит | 3 |
| `GET /me/loans` | мои кредиты | 3 |
| `GET /me/loans/{loan_id}` | кредит с графиком платежей | 3 |
| `POST /me/loans/{loan_id}/payments` | погасить кредит | 3 |

### Справочники (для всех, кто вошёл)

| Метод и путь | Что делает | Этап |
|---|---|---|
| `GET /currencies` | валюты | 1 |
| `GET /exchange-rates` | текущие курсы | 3 |
| `GET /loan-tariffs` | кредитные тарифы | 3 |

### Сотрудник: онбординг и комплаенс

| Метод и путь | Что делает | Этап | Доступ |
|---|---|---|---|
| `GET /staff/customers` | поиск клиентов | 1 | все сотрудники |
| `GET /staff/customers/{customer_id}` | один клиент | 1 | все сотрудники |
| `GET /staff/registration-applications` | очередь заявок | 1 | onboarding, compliance |
| `GET /staff/registration-applications/{application_id}` | заявка со всем для проверки | 1 | onboarding, compliance |
| `POST /staff/registration-applications/{application_id}/verifications` | результат проверки данных | 1 | onboarding |
| `GET /staff/watchlists` | списки Sanctions и PEP | 1 | compliance |
| `POST /staff/customers/{customer_id}/screenings` | результат проверки по списку | 1 | compliance |
| `PUT /staff/customers/{customer_id}/risk-rating` | установить риск клиента | 1 | compliance |
| `POST /staff/registration-applications/{application_id}/compliance-check` | одобрить или отклонить клиента | 1 | compliance |

### Сотрудник: счета и платежи

| Метод и путь | Что делает | Этап | Доступ |
|---|---|---|---|
| `GET /staff/accounts` | счета | 1 | core_banking |
| `PUT /staff/accounts/{account_no}/status` | заморозить, активировать, закрыть счёт | 1 | core_banking |
| `POST /staff/accounts/{account_no}/deposits` | пополнить счёт наличными | 1 | core_banking |
| `GET /staff/transactions` | транзакции | 2 | core_banking, monitoring, payments |
| `GET /staff/transactions/{transaction_id}` | транзакция с проводками | 2 | core_banking, monitoring, payments |
| `GET /staff/payments` | платёжные поручения | 2 | payments |

### Сотрудник: мониторинг

| Метод и путь | Что делает | Этап | Доступ |
|---|---|---|---|
| `GET /staff/monitoring-rules` | правила | 2 | monitoring |
| `POST /staff/monitoring-rules` | добавить правило | 2 | monitoring |
| `PATCH /staff/monitoring-rules/{rule_id}` | изменить порог | 2 | monitoring |
| `GET /staff/fraud-alerts` | тревоги | 2 | monitoring |
| `GET /staff/investigation-cases` | расследования | 2 | monitoring |
| `POST /staff/investigation-cases` | открыть расследование по тревогам | 2 | monitoring |
| `GET /staff/investigation-cases/{case_id}` | одно расследование | 2 | monitoring |
| `POST /staff/investigation-cases/{case_id}/decision` | закрыть: пропустить или заблокировать | 2 | monitoring |

### Сотрудник: карты

| Метод и путь | Что делает | Этап | Доступ |
|---|---|---|---|
| `GET /staff/card-requests` | очередь запросов на карту | 3 | cards |
| `POST /staff/card-requests/{request_id}/decision` | одобрить или отклонить | 3 | cards |
| `GET /staff/cards/{card_id}` | одна карта | 3 | cards |
| `POST /staff/cards/{card_id}/status` | изменить статус карты | 3 | cards, monitoring |

### Сотрудник: кредиты

| Метод и путь | Что делает | Этап | Доступ |
|---|---|---|---|
| `GET /staff/loan-applications` | очередь заявок на кредит | 3 | loans |
| `GET /staff/loan-applications/{loan_application_id}` | одна заявка | 3 | loans |
| `POST /staff/loan-applications/{loan_application_id}/decision` | одобрить или отклонить | 3 | loans |
| `POST /staff/loan-tariffs` | добавить тариф | 3 | loans |
| `GET /staff/loans` | кредиты | 3 | loans |
| `GET /staff/loans/{loan_id}` | кредит с графиком | 3 | loans |
| `GET /staff/delinquency-cases` | просрочки | 3 | loans |
| `PATCH /staff/delinquency-cases/{delinquency_id}` | перевести на другой этап | 3 | loans |

### Сотрудник: казначейство

| Метод и путь | Что делает | Этап | Доступ |
|---|---|---|---|
| `GET /staff/exchange-rates` | все курсы, включая историю и ожидающие | 3 | treasury |
| `POST /staff/exchange-rates/refresh` | загрузить курсы из источника | 3 | treasury |
| `POST /staff/exchange-rates/override` | ввести курс вручную | 3 | treasury |
| `POST /staff/exchange-rates/{rate_id}/decision` | одобрить или отклонить курс (CFO) | 3 | treasury |
| `GET /staff/spreads` | спреды | 3 | treasury |
| `POST /staff/spreads` | новый спред | 3 | treasury |

### Сотрудник: администрирование

| Метод и путь | Что делает | Этап | Доступ |
|---|---|---|---|
| `GET /staff/departments` | департаменты | 1 | все сотрудники |
| `GET /staff/employees` | сотрудники | 1 | admin |
| `POST /staff/employees` | добавить сотрудника | 1 | admin |
| `PATCH /staff/employees/{employee_id}` | изменить сотрудника | 1 | admin |
| `POST /staff/nl2sql` | вопрос к базе на английском | 3 | все сотрудники |
| `POST /staff/simulator/card-payments` | имитация оплаты картой, для демо | 3 | admin |

## Для бэкенда: чего нет в ERD

ERD описывает предметную область. Для работы API в базе нужны ещё технические поля:

| Где | Что добавить | Зачем |
|---|---|---|
| новая таблица `user_account` | email, хеш пароля, `customer_id` или `employee_id` | вход |
| новая таблица `session` | токен, пользователь, срок | cookie |
| новая таблица `idempotency_key` | ключ, пользователь, ответ | защита от двойного платежа |
| `payment_instruction` | `to_account_no`, `type`, `bank_name`, `created_at` | получатель перевода |
| `card_request` | `account_no`, `card_type`, `form`, `replaces_card_id` | какую карту выпустить |
| `card` | последние 4 цифры | показать номер карты |
| `loan_application` | `account_no` | куда зачислить кредит |
| `loan_tariff` | `currency_code` | в какой валюте лимит и штраф |
| `exchange_rate` | `status` | курс ждёт одобрения или уже действует |

`department` в `Session` и `Employee` это код департамента, в котором работает сотрудник.

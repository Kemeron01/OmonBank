# OmonBank Frontend

React, TypeScript, Vite, Tailwind CSS, Radix (основа shadcn/ui), TanStack Query, React Router, Tabler Icons, Vitest. Нужен Node.js 24. Дизайн: [Figma](https://www.figma.com/design/jPa2sgsY5Hr8VpV60QsTVD/OmonBank).

## Запуск

Сначала бэкенд на порту 8080 (ветка `develop`, `src/README.md`), затем:

```bash
npm install
npm run dev
```

Dev-сервер передаёт запросы `/api` бэкенду. Другой адрес: переменная `API_PROXY_TARGET`, см. `.env.example`.

| Команда | Что делает |
|---|---|
| `npm run dev` | dev-сервер |
| `npm run build` | проверка типов и сборка в `dist/` |
| `npm run lint` | линтер |
| `npm test` | тесты |

## Структура `src/`

- `app/`: запуск приложения и главные маршруты
- `features/`: страницы по разделам. `customer/routes.tsx` все страницы клиента, `staff/routes.tsx` все страницы сотрудника и кому они доступны
- `components/ui/`: кнопки, поля, таблицы, статусы, диалоги
- `components/layout/`: меню и каркас страницы. Пункты меню по отделам: `menu.ts`
- `lib/`: запросы к API, сессия, форматирование денег и дат
- `types/api.d.ts`: типы из контракта API, руками не менять
- `test/`: настройка тестов и поддельный сервер

## Правила

- **Деньги** приходят целым числом в наименьшей единице. Показ и ввод только через `formatMoney` и `parseMoney`.
- **Загрузка данных**: `useApi(путь)`, на странице `<Loaded query={...}>` сам покажет загрузку, ошибку или данные.
- **Изменение данных**: `useAction(...)`. После успеха все данные на экране загружаются заново.
- **Платежи** отправляются с ключом из `useOnceKey()`, чтобы повтор после обрыва связи не списал деньги дважды.
- **Доступ** всегда проверяет сервер. Меню и `only` в маршрутах только прячут чужие разделы.

Если контракт изменился, обновите типы (нужен `api/openapi.yaml` из `develop`):

```bash
npx openapi-typescript ../api/openapi.yaml -o src/types/api.d.ts
```

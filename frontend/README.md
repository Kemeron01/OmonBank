# OmonBank Frontend

React, TypeScript, Vite, React Router, TanStack Query, Vitest, Oxlint. Нужен Node.js 24.

```bash
npm install
npm run dev
```

| Команда | Что делает |
|---|---|
| `npm run dev` | dev-сервер, `/api` проксируется на Go-бэкенд (`localhost:8080`) |
| `npm run build` | проверка типов и сборка в `dist/` |
| `npm run lint` | линтер |
| `npm test` | тесты |

Настройки окружения описаны в `.env.example`.

## Структура `src/`

- `app/`: корневой компонент, провайдеры, маршруты
- `pages/`: страницы
- `features/`: бизнес-модули, по папке на каждый
- `components/`: общие компоненты (`layout/`, `ui/`)
- `hooks/`: общие хуки
- `lib/`: утилиты и клиент API
- `styles/`, `assets/`, `types/`: глобальные стили, картинки, общие типы
- `test/`: настройка тестов

Импорт из `src/` пишется через `@/`, например `@/lib/api`.

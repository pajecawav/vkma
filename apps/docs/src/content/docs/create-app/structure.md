---
title: "Структура приложения create-app"
description: "Что генерирует генератор проектов: дерево файлов, скрипты, конфиги devtools и деплоя."
sidebar:
    order: 3
    label: "Структура"
---

В пресете `router` файлы расположены так:

```
my-app/
├── index.html              # точка входа: <div id="root">, lang="ru"
├── package.json            # имя из каталога, скрипты, диапазоны с ^
├── tsconfig.json           # strict, moduleResolution: bundler, noEmit
├── vite.config.ts          # react() + vkmaDevtools() + vkmaTunnel()
├── vkma-deploy.config.ts   # appId, staticPath, endpoints
├── .gitignore
├── .mcp.json               # серверы документации, если выбран MCP
├── .agents/skills/         # локальные ссылки на подключённые скиллы
├── skills-lock.json        # источники и версии после синхронизации
├── AGENTS.md               # инструкции для ИИ-агента
├── README.md               # как запускать и деплоить
└── src/
    ├── main.tsx            # VKWebAppInit + провайдеры + роутер
    ├── app.tsx             # createApp: views, modals, popouts
    ├── shell.tsx           # Epic + Tabbar, история из роутера
    ├── overlays.tsx        # глобальное модальное окно и popout
    ├── data.ts             # демо-контент ленты
    └── panels/
        ├── feed/           # feed.panel.ts (объявление View) + feed.ui.tsx + post.ui.tsx
        ├── more/           # more.panel.ts + more.ui.tsx + notifications.ui.tsx
        └── profile/        # profile.panel.ts + profile.ui.tsx + settings.ui.tsx
```

В `base` интерфейс находится в `src/App.tsx`, стили в `src/App.css`. В `vkui` общая навигация находится в `src/App.tsx`, экраны в `src/views/`.

В [пресете `game`](/create-app/presets/#game) разметка находится в `index.html`, инициализация моста и игровой цикл — в `src/main.ts`, чтение и сохранение рекорда — в `src/storage.ts`. В `vite.config.ts` нет `react()`, а `base: "./"` позволяет разместить сборку в подкаталоге.

## Скрипты

| Скрипт        | Что делает                                                      |
| ------------- | --------------------------------------------------------------- |
| `dev`         | Запустить dev-сервер с панелью `/__vkma/`                       |
| `build`       | Проверить типы и собрать приложение в `dist/`                   |
| `preview`     | Открыть готовую сборку на локальном сервере                     |
| `skills:sync` | Подключить скиллы из пакетов `@vkma.dev/*` для Codex и OpenCode |
| `deploy`      | Опубликовать `dist/` в хостинге VK Mini Apps                    |
| `tunnel`      | Создать публичный HTTPS-адрес для локального порта 5173         |

Запускайте скрипты через `npm run <имя>` или свой менеджер пакетов. Ошибки типов останавливают сборку. Скрипт `deploy` не выполняет `build`, поэтому перед публикацией запустите `npm run build`.

## vite.config.ts

```ts
import react from "@vitejs/plugin-react";
import { vkmaDevtools } from "@vkma.dev/devtools";
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [react(), vkmaDevtools({ mcp: false }), vkmaTunnel({ enabled: false })],
});
```

Панель [devtools](/devtools/) уже включена. Чтобы открыть приложение на телефоне, выберите один способ запуска [туннеля](/tunnel/):

- Замените `enabled: false` на `enabled: true`. Туннель запустится вместе с Vite.
- Оставьте плагин выключенным и запустите `npm run tunnel` во втором терминале. Dev-сервер должен работать на порту 5173.

Не запускайте оба варианта одновременно с одним профилем.

## vkma-deploy.config.ts

```ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    // Создайте приложение на dev.vk.com/admin/apps-list и впишите его id.
    appId: 0,
    staticPath: "./dist",
    endpoints: {
        mobile: "index.html",
        mvk: "index.html",
        web: "index.html",
    },
    environment: "both",
});
```

Замените `appId: 0` на ID своего мини-приложения или игры. Один раз выполните `npx vkma-deploy login`, затем для публикации запускайте `npm run build` и `npm run deploy`. Настройки окружения и обновления URL описаны в разделе [deploy](/deploy/).

## main.tsx

Здесь приложение отправляет `VKWebAppInit` и подключает корневой React-компонент. В пресетах с VKUI здесь также подключён [`VKBridgeConfigProvider`](/vkui-bridge/), а в `router` настроена связь навигации с хостом.

## package.json

Проект использует ES-модули и требует Node.js 22.18 или новее. Версии зависимостей записаны диапазонами с `^`. Сохраните lock-файл в репозитории, чтобы команда и CI устанавливали одинаковые версии.

Какой пресет что генерирует, рассказано в [пресетах](/create-app/presets/), а управление генерацией описано в [CLI](/create-app/cli/).

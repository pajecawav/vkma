---
title: "Структура приложения create-app"
description: "Что генерирует генератор проектов: дерево файлов, скрипты, конфиги devtools и деплоя."
sidebar:
    order: 3
    label: "Структура"
---

Дерево пресета `router` — самый полный из трёх (отличия ниже):

```
my-app/
├── index.html              # точка входа: <div id="root">, lang="ru"
├── package.json            # имя из каталога, скрипты, диапазоны с ^
├── tsconfig.json           # strict, moduleResolution: bundler, noEmit
├── vite.config.ts          # react() + vkmaDevtools() + vkmaTunnel()
├── vkma-deploy.config.ts   # appId, staticPath, endpoints
├── .gitignore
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

В `base` вместо `app.tsx`, `shell.tsx` и `panels/` — один `App.tsx` с примером работы с мостом плюс `App.css`. В `vkui` — `App.tsx` с Epic/Tabbar на `useState` и каталог `views/` (`ProfileView`, `FeedView`, `MoreView`).

## Скрипты

| Скрипт    | Что делает                                                        |
| --------- | ----------------------------------------------------------------- |
| `dev`     | `vite` — dev-сервер с панелью `/__vkma/`                          |
| `build`   | `tsc --noEmit && vite build` — проверка типов, сборка в `dist/`   |
| `preview` | `vite preview` — локальный прогон сборки                          |
| `deploy`  | `vkma-deploy` — публикация `dist/` в хостинг VK Mini Apps         |
| `tunnel`  | `vkma-tunnel --port 5173` — публичный HTTPS-адрес для dev-сервера |

`build` сначала прогоняет `tsc --noEmit` по строгой конфигурации TypeScript. Сборка не начнётся, пока есть ошибки типов.

`tunnel` — отдельный процесс: CLI `vkma-tunnel` поднимает туннель к уже запущенному dev-серверу на 5173 и печатает адрес. Плагин в `vite.config.ts` (ниже) делает то же, но сам, вместе с dev-сервером.

## vite.config.ts

```ts
import react from "@vitejs/plugin-react";
import { vkmaDevtools } from "@vkma.dev/devtools";
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [react(), vkmaDevtools(), vkmaTunnel({ enabled: false })],
});
```

Плагин `vkmaDevtools()` добавляет панель devtools на `/__vkma/`: журнал всех событий моста, подключённые клиенты и execute. У моста в приложении уже есть журнал событий, панель видит трафик без настройки.

Плагин `vkmaTunnel()` из `@vkma.dev/tunnel` даёт dev-серверу публичный HTTPS-адрес: приложение можно открыть на телефоне или вписать адрес в настройки VK-приложения, не деплоя. В шаблоне он **выключен** (`enabled: false`) и включается явно, одним из двух способов:

- `enabled: true` — туннель поднимается вместе с dev-сервером и печатает адрес рядом со строками Vite;
- `npm run tunnel` во втором терминале при запущенном dev-сервере, плагин остаётся выключен.

Выберите одно из двух: оба способа делят профиль проекта и спорили бы за его маршрут. Подробности в разделе [tunnel](/tunnel/).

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

Деплой: проставь `appId`, один раз войди через `npx vkma-deploy login`, затем `npm run deploy`. Подробности в разделе [deploy](/deploy/).

## main.tsx

Общее для всех пресетов: `bridge.send("VKWebAppInit")` убирает экран загрузки хоста, дальше `createRoot` с `StrictMode`. Отличия по пресетам:

- `base` — монтирует `<App />`;
- `vkui` — подключает `vkui.css` и оборачивает `<App />` в `<VKBridgeConfigProvider>` из `@vkma.dev/vkui-bridge`;
- `router` — то же, плюс `RouterProvider` и две связки: `createBridgeSync` сообщает хосту локацию приложения, `createSwipeBackManager` включает нативный жест «назад» (swipe-back).

## package.json

Имя пакета получается из имени каталога с заменой недопустимых символов (`My App` → `my-app`), `private: true`, `type: "module"`, `engines.node: >=22.18.0`. Версии зависимостей — диапазоны с `^`. Заголовок в `index.html` и README подставляется из имени приложения.

Какой пресет что генерирует, рассказано в [пресетах](/create-app/presets/), а управление генерацией описано в [CLI](/create-app/cli/).

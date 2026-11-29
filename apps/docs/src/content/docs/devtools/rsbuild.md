---
title: "vkmaDevtoolsRsbuild: панель devtools в Rsbuild"
description: "vkmaDevtoolsRsbuild: та же панель /__vkma/ в Rsbuild, без Vite."
sidebar:
    order: 2
    label: "Rsbuild-адаптер"
---

Rsbuild-приложению Vite не нужен. Адаптер живёт в точке входа `@vkma.dev/devtools/rsbuild`:

```sh
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe
# или: pnpm add -D / yarn add -D / bun add -D
```

Необязательная зависимость — `@rsbuild/core` >= 1.0. Подключите плагин в `rsbuild.config.ts`:

```ts
import { defineConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";
import { vkmaDevtoolsRsbuild } from "@vkma.dev/devtools/rsbuild";

export default defineConfig({
    plugins: [pluginReact(), vkmaDevtoolsRsbuild()],
});
```

Строка `vkma devtools → …` печатается при старте dev-сервера рядом с адресами приложения.

## Отличия от плагина для Vite

Адрес и авторизация те же, что у плагина для Vite: панель на `/__vkma/`, подтверждение по одноразовому коду при первом подключении. Соединение переживает рестарты dev-сервера, история не теряется.

Всё остальное — то же, что у [Vite-плагина](/devtools/vite/):

- **Панель `/__vkma/`** с теми же данными ([обзор](/devtools/panel/)).
- **Подмена импортов `@vkontakte/vk-bridge` на `@vkma.dev/bridge`** для всего графа модулей.
- **Плавающая кнопка (FAB)** на странице приложения с теми же положениями.
- **[MCP-сервер](/devtools/mcp/)** с теми же режимами доверия.

## Опции

```ts
vkmaDevtoolsRsbuild({
    base: "/__vkma/",
    alias: true,
    fabPosition: "bottom-left",
    mcp: false,
    allowedOrigins: false,
});
```

| Опция            | Тип                                               | По умолчанию    | Что делает                                                                                                 |
| ---------------- | ------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------- |
| `base`           | `string`                                          | `"/__vkma/"`    | Начало адресов панели и MCP-сервера                                                                        |
| `alias`          | `boolean`                                         | `true`          | Подмена импортов `@vkontakte/vk-bridge`; `false` — если приложение импортирует `@vkma.dev/bridge` напрямую |
| `fabPosition`    | `"bottom-left"` \| `"bottom"` \| `"bottom-right"` | `"bottom-left"` | Начальное положение плавающей кнопки; выбор из панели запоминается на origin и побеждает                   |
| `mcp`            | `boolean` или объект `McpRouteOptions`            | `false`         | MCP-инструменты на `<base>__mcp`                                                                           |
| `allowedOrigins` | `false` или список origin                         | `false`         | Проверка `Origin` у WebSocket-соединений                                                                   |

Отличия от плагина для Vite: нет `hub` (встроение в Vite DevTools) и нет `bridge` (дополнительные настройки соединения).

## Дальше

- [Панель](/devtools/panel/) — timeline, execute, клиенты.
- [MCP](/devtools/mcp/) — трафик моста и execute для AI-агентов.

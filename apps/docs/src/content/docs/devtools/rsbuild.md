---
title: "vkmaDevtoolsRsbuild: панель devtools в Rsbuild"
description: "vkmaDevtoolsRsbuild: та же панель /__vkma/ в Rsbuild, без Vite."
sidebar:
    order: 2
    label: "Rsbuild-адаптер"
---

Для проекта на Rsbuild установите адаптер и его зависимости. Vite устанавливать не нужно:

```sh
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe
# или: pnpm add -D / yarn add -D / bun add -D
```

В существующем проекте с `@rsbuild/core` версии 1.0 или новее добавьте плагин в `rsbuild.config.ts`:

```ts
// rsbuild.config.ts
import { defineConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";
import { vkmaDevtoolsRsbuild } from "@vkma.dev/devtools/rsbuild";

export default defineConfig({
    plugins: [pluginReact(), vkmaDevtoolsRsbuild()],
});
```

Запустите dev-сервер и откройте адрес панели из терминала. При первом подключении подтвердите браузер одноразовым кодом.

## Отличия от плагина для Vite

Доступны та же [панель](/devtools/panel/) на `/__vkma/`, плавающая кнопка, подмена импортов моста и [MCP](/devtools/mcp/).

Rsbuild-адаптер не поддерживает опции `hub` и `bridge`. Для подключения с телефона учитывайте, что WebSocket-соединение использует отдельный порт. Он также должен быть доступен с устройства.

## Опции

```ts
vkmaDevtoolsRsbuild({
    enabled: true,
    base: "/__vkma/",
    alias: true,
    fabPosition: "bottom-left",
    initiator: false,
    mcp: false,
    allowedOrigins: false,
});
```

| Опция            | Тип                                               | По умолчанию    | Что делает                                                                                                 |
| ---------------- | ------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------- |
| `enabled`        | `boolean`                                         | `true`          | `false` отключает панель, сбор событий, подмену Bridge, MCP и отдельный WebSocket-сервер                   |
| `base`           | `string`                                          | `"/__vkma/"`    | Начало адресов панели и MCP-сервера                                                                        |
| `alias`          | `boolean`                                         | `true`          | Подмена импортов `@vkontakte/vk-bridge`; `false` — если приложение импортирует `@vkma.dev/bridge` напрямую |
| `fabPosition`    | `"bottom-left"` \| `"bottom"` \| `"bottom-right"` | `"bottom-left"` | Начальное положение плавающей кнопки; выбор из панели запоминается на origin и побеждает                   |
| `initiator`      | `boolean`                                         | `false`         | Показывать стек вызовов `bridge.send` в журнале с координатами в собранном JavaScript                      |
| `mcp`            | `boolean` или объект `McpRouteOptions`            | `false`         | MCP-инструменты на `<base>__mcp`                                                                           |
| `allowedOrigins` | `false` или список origin                         | `false`         | Проверка `Origin` у WebSocket-соединений                                                                   |

Если приложение напрямую использует `@vkma.dev/bridge`, задайте `alias: false`. Выбор положения кнопки в панели сохраняется и имеет приоритет над `fabPosition`.

## Дальше

- [Работа с панелью](/devtools/panel/)
- [Подключение MCP](/devtools/mcp/)

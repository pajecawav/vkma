---
title: "Подключение devtools к Vite"
description: "vkmaDevtools в vite.config: панель /__vkma/, подмена импортов моста и плавающая кнопка одной строкой."
sidebar:
    order: 1
    label: "Vite-плагин"
---

Установите devtools, [мост](/bridge/) и Vite-адаптер devframe:

```sh
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe @devframes/vite
# или: pnpm add -D / yarn add -D / bun add -D
```

Добавьте `vkmaDevtools()` в список плагинов существующего `vite.config.ts`:

```ts
// vite.config.ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools()],
};
```

Запустите dev-сервер и откройте адрес панели из терминала, обычно `http://localhost:5173/__vkma/`. Также доступна плавающая кнопка на странице приложения. При первом подключении подтвердите браузер кодом из терминала.

## Что делает плагин

Плагин показывает трафик моста в [панели](/devtools/panel/). Если приложение использует `@vkontakte/vk-bridge`, он заменяет его на `@vkma.dev/bridge` в dev-сборке, включая импорты из зависимостей. Производственная сборка не меняется.

## Опции

```ts
vkmaDevtools({
    enabled: true,
    base: "/__vkma/",
    alias: true,
    fabPosition: "bottom-left",
    initiator: true,
    mcp: false,
    allowedOrigins: false,
    hub: false,
});
```

| Опция            | Тип                                               | По умолчанию    | Что делает                                                                                                                        |
| ---------------- | ------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`        | `boolean`                                         | `true`          | `false` отключает весь плагин: панель, сбор событий, подмену Bridge, MCP и вкладку VKMA в Vite DevTools                           |
| `base`           | `string`                                          | `"/__vkma/"`    | Начало адресов панели и [MCP-сервера](/devtools/mcp/)                                                                             |
| `alias`          | `boolean`                                         | `true`          | Подмена импортов `@vkontakte/vk-bridge` на `@vkma.dev/bridge` в dev-сборке                                                        |
| `initiator`      | `boolean`                                         | `true`          | Собирать стек вызовов `bridge.send` для журнала                                                                                   |
| `fabPosition`    | `"bottom-left"` \| `"bottom"` \| `"bottom-right"` | `"bottom-left"` | Начальное положение FAB; выбор, сделанный в панели, запоминается на origin и побеждает это значение                               |
| `mcp`            | `boolean` или объект `McpRouteOptions`            | `false`         | [MCP-инструменты](/devtools/mcp/) на `<base>__mcp` для AI-агентов                                                                 |
| `allowedOrigins` | `false` или список origin                         | `false`         | Проверка `Origin` у WebSocket-соединений; `false` — любой origin (граница доверия — подтверждение по одноразовому коду, см. ниже) |
| `hub`            | `boolean`                                         | `false`         | Панель встроена в [Vite DevTools](#vite-devtools-dock) вместо отдельной страницы                                                  |
| `bridge`         | объект                                            | —               | Дополнительные настройки соединения панели с dev-сервером. Редко нужно                                                            |

Выбранное в панели положение кнопки сохраняется для адреса dev-сервера и имеет приоритет над `fabPosition`.

Чтобы отключать плагин на время запуска, задайте `vkmaDevtools({ enabled: process.env.VKMA_DEVTOOLS !== "0" })`. Тогда `VKMA_DEVTOOLS=0 pnpm dev` запустит приложение без панели и перехвата вызовов.

### Стек вызовов

Чтобы найти место вызова, раскройте запрос в журнале. В строке **Источник вызова** нажмите на подчёркнутое имя файла, чтобы открыть его в редакторе на машине с dev-сервером. Если запрос отправил соседний пакет в монорепозитории, рядом с файлом появится имя пакета. Без подходящей карты исходников видны координаты загруженного JavaScript.

Нажмите на стрелку в строке **Источник вызова**, чтобы раскрыть стек. Вызовы из `node_modules` и кадры, помеченные в карте исходников как `ignoreList`, по умолчанию скрыты. Нажмите **Показать исключённые кадры**, чтобы вернуть их на свои места. Если скрыты все кадры, раскройте **Стек зависимостей**.

Плагин собирает стек при каждом `bridge.send`. Чтобы отключить сбор, например на время замеров производительности, укажите `vkmaDevtools({ initiator: false })` и перезагрузите приложение.

### Прямой импорт @vkma.dev/bridge

Если приложение импортирует `@vkma.dev/bridge` напрямую, подмена не нужна. Панель сама найдёт журнал событий пакета. Отключите подмену:

```ts
vkmaDevtools({ alias: false });
```

Оставьте `alias: true`, если нужно видеть также запросы зависимостей, которые используют `@vkontakte/vk-bridge`.

## Телефон и туннели

1. Запустите Vite с `--host`.
2. Откройте приложение на телефоне по адресу компьютера в локальной сети.
3. Подтвердите новый браузер одноразовым кодом из терминала.

Телефон появится в разделе «Клиенты». Подтверждённые браузеры запоминаются. Для публичного HTTPS-адреса используйте [`@vkma.dev/tunnel`](/tunnel/).

По умолчанию `allowedOrigins: false` не ограничивает `Origin`, но подтверждение кодом остаётся обязательным для нового браузера. Чтобы дополнительно ограничить адрес страницы, задайте, например, `allowedOrigins: ["http://192.168.1.5:5173"]`.

## Vite DevTools dock

С установленным [`@vitejs/devtools`](https://devtools.vite.dev/) панель можно встроить в Vite DevTools вместо отдельной страницы:

```ts
import { DevTools } from "@vitejs/devtools";
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [DevTools(), vkmaDevtools({ hub: true })],
};
```

При `hub: true` панель открывается внутри Vite DevTools, а [MCP](/devtools/mcp/) доступен на `/__devtools/__mcp`. Опция `mcp` плагина в этом режиме не применяется.

## Дальше

- [Работа с панелью](/devtools/panel/)
- [Подключение MCP](/devtools/mcp/)

---
title: "vkmaDevtools: Vite-плагин, подмена импортов моста и плавающая кнопка"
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

Добавьте плагин в `vite.config.ts`:

```ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools()],
};
```

Запустите `vite dev`. Рядом с адресом приложения терминал печатает `vkma devtools → http://localhost:5173/__vkma/`. Что внутри панели в [обзоре](/devtools/panel/).

## Что делает плагин

- **Панель `/__vkma/`.** На порту самого dev-сервера. Отдельный сервер не поднимается. `/__vkma` без слеша перенаправляется (308) на `/__vkma/`.
- **Подмена импортов моста.** Импорты `@vkontakte/vk-bridge`, в том числе из зависимостей, ведут на `@vkma.dev/bridge` с встроенным журналом событий: весь трафик приложения виден панели, код приложения менять не нужно.
- **Плавающая кнопка (FAB).** Открывает ту же панель оверлеем прямо на странице приложения.

## Опции

```ts
vkmaDevtools({
    base: "/__vkma/",
    alias: true,
    fabPosition: "bottom-left",
    mcp: false,
    allowedOrigins: false,
    hub: false,
});
```

| Опция            | Тип                                               | По умолчанию    | Что делает                                                                                                                        |
| ---------------- | ------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `base`           | `string`                                          | `"/__vkma/"`    | Начало адресов панели и [MCP-сервера](/devtools/mcp/)                                                                             |
| `alias`          | `boolean`                                         | `true`          | Подмена импортов `@vkontakte/vk-bridge` на `@vkma.dev/bridge` в dev-сборке                                                        |
| `fabPosition`    | `"bottom-left"` \| `"bottom"` \| `"bottom-right"` | `"bottom-left"` | Начальное положение FAB; выбор, сделанный в панели, запоминается на origin и побеждает это значение                               |
| `mcp`            | `boolean` или объект `McpRouteOptions`            | `false`         | [MCP-инструменты](/devtools/mcp/) на `<base>__mcp` для AI-агентов                                                                 |
| `allowedOrigins` | `false` или список origin                         | `false`         | Проверка `Origin` у WebSocket-соединений; `false` — любой origin (граница доверия — подтверждение по одноразовому коду, см. ниже) |
| `hub`            | `boolean`                                         | `false`         | Панель встроена в [Vite DevTools](#vite-devtools-dock) вместо отдельной страницы                                                  |
| `bridge`         | объект                                            | —               | Дополнительные настройки соединения панели с dev-сервером. Редко нужно                                                            |

Плагин работает только в dev (`apply: "serve"`), прод-сборку он не трогает.

## Прямой импорт @vkma.dev/bridge

Если приложение импортирует `@vkma.dev/bridge` напрямую, подмена не нужна. Панель сама найдёт журнал событий пакета. Отключите подмену:

```ts
vkmaDevtools({ alias: false });
```

Подмена нужна ровно для одного: чтобы вызовы `@vkontakte/vk-bridge` в чужом коде тоже попадали в журнал событий.

## Телефон и туннели

Запустите `vite --host` и откройте приложение с телефона по локальной сети. Он станет ещё одним клиентом панели. Первое подключение браузера подтверждается одноразовым кодом: код печатается в терминале dev-сервера (рядом печатается ссылка одного клика), доверенные браузеры запоминаются. Проверка заголовка `Origin` у WebSocket-соединений по умолчанию открыта. Границей доверия остаётся одноразовый код; передайте `allowedOrigins: ["http://192.168.1.5:5173"]`, чтобы закрыть и её.

Для публичного адреса вместо локальной сети подними туннель пакетом [`@vkma.dev/tunnel`](/tunnel/).

## Vite DevTools dock

С установленным [`@vitejs/devtools`](https://devtools.vite.dev/) панель можно встроить в Vite DevTools вместо отдельной страницы:

```ts
import { DevTools } from "@vitejs/devtools";
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [DevTools(), vkmaDevtools({ hub: true })],
};
```

Vite DevTools берёт на себя панель, плагин — подмену импортов моста и плавающую кнопку. [MCP](/devtools/mcp/) агрегируется в адрес `/__devtools/__mcp`, опция `mcp` игнорируется. Без `hub: true` ничего не меняется, с Vite DevTools или без него.

## Дальше

- [Панель](/devtools/panel/) — timeline, execute, клиенты.
- [MCP](/devtools/mcp/) — трафик моста и execute для AI-агентов.

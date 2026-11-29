---
title: "Быстрый старт VK Mini Apps"
description: Что такое vkma.dev, быстрый старт через create-app и карта пакетов.
---

vkma.dev — инструментарий для VK Mini Apps: собственный мост к платформе, роутер, devtools-панель, деплой и типизированные схемы событий и VK API. Пакеты публикуются под префиксом `@vkma.dev` и работают по отдельности: можно взять только мост, а можно собрать весь стек.

## Быстрый старт

```sh
npm create @vkma.dev/app my-app
```

CLI сгенерирует проект, установит зависимости и инициализирует git. Пресет выбирается интерактивно; без TTY передавайте флаги:

```sh
npm create @vkma.dev/app my-app -- --preset router --pm pnpm
```

| Пресет                  | Стек                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `base`                  | React + Vite + `@vkma.dev/bridge`, devtools-панель, деплой, без библиотеки интерфейса      |
| `vkui`                  | `base` + VKUI 8, навигация Epic/Tabbar на локальном состоянии                              |
| `router` (по умолчанию) | `base` + `@vkma.dev/router` + VKUI, View, панели, модальные окна и popout, управляемые URL |

Дальше:

```sh
cd my-app
npm run dev
```

Панель devtools уже встроена в dev-сервер: откройте `/__vkma/` и увидите весь диалог с мостом в реальном времени.

## Пакеты

| Пакет                              | Что делает                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [`create-app`](/create-app/)       | генератор проекта: приложение на Vite за одну команду                                                     |
| [`bridge`](/bridge/)               | независимый VK Bridge: `send`/`subscribe`, таймауты, журнал событий для диагностики                       |
| [`router`](/router/)               | роутер на TanStack Router: View, панели, модальные окна и popout как URL                                  |
| [`devtools`](/devtools/)           | панель `/__vkma/` на вашем dev-сервере, расширение браузера и инспектор: журнал событий, execute, клиенты |
| [`deploy`](/deploy/)               | деплой статики в хостинг VK Mini Apps                                                                     |
| [`tunnel`](/tunnel/)               | публичные HTTPS-туннели к dev-серверу, стабильный URL через opentunnel или Cloudflare Tunnel              |
| [`vkui-bridge`](/vkui-bridge/)     | React-провайдер: тема, отступы и адаптивность хоста в VKUI                                                |
| [`bridge-schema`](/bridge-schema/) | каталог событий VK Bridge как данные + типы TypeScript                                                    |
| [`api-schema`](/api-schema/)       | типы и zod/valibot-схемы всего VK API                                                                     |

## Ручная установка

Генератор проекта не обязателен. Мост в существующий проект:

```sh
npm install @vkma.dev/bridge
# или: pnpm add / yarn add / bun add
```

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");
```

Devtools к нему (Vite):

```sh
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe @devframes/vite
# или: pnpm add -D / yarn add -D / bun add -D
```

```ts
// vite.config.ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools()],
};
```

Деплой:

```sh
npm install -D @vkma.dev/deploy
# или: pnpm add -D / yarn add -D / bun add -D
npx vkma-deploy init
npx vkma-deploy login
npx vkma-deploy
```

## Что дальше

- [create-app](/create-app/) — генератор проекта: приложение на Vite за одну команду
- [bridge](/bridge/) — отправка событий и подписки, таймауты, журнал событий
- [router](/router/) — навигация мини-приложения на URL
- [devtools](/devtools/) — панель разработчика, расширение браузера и инспектор
- [deploy](/deploy/) — сборка и публикация в хостинг VK
- [tunnel](/tunnel/) — публичные HTTPS-туннели к dev-серверу, стабильный URL через opentunnel или Cloudflare Tunnel
- [vkui-bridge](/vkui-bridge/) — React-провайдер: тема, отступы и адаптивность хоста в VKUI
- [bridge-schema](/bridge-schema/) — каталог событий VK Bridge как данные + типы TypeScript
- [api-schema](/api-schema/) — типы и zod/valibot-схемы всего VK API

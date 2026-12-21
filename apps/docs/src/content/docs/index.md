---
title: "Разработка VK Mini Apps и HTML5-игр для ВКонтакте"
description: "Как создать мини-приложение или игру для ВК, подключить VK Bridge, проверить запуск на телефоне и опубликовать проект в VK Mini Apps или VK Games."
---

Для мини-приложения начните с шаблона на React и Vite. Для VK Games можно взять готовую браузерную игру или [шаблон кликера на TypeScript](/create-app/presets/#game). В обоих случаях [devtools](/devtools/) покажут, какие запросы VK Bridge отправил проект и что ответил ВКонтакте.

- [Создать мини-приложение ВКонтакте на React и Vite](/create-vk-mini-app/)
- [Создать и опубликовать HTML5-игру в VK Games](/publish-vk-html5-game/)
- [Подключить MCP и скиллы для VK Mini Apps и игр](/mcp/)

## Быстрый старт

```sh
npm create @vkma.dev/app my-app
```

Выберите пресет в терминале и подтвердите установку зависимостей. Генератор также предложит инициализировать Git. Для запуска без интерактивного терминала укажите параметры явно:

```sh
npm create @vkma.dev/app my-app -- --preset router
```

| Пресет                  | Стек                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `base`                  | React + Vite + `@vkma.dev/bridge`, devtools-панель, деплой, без библиотеки интерфейса      |
| `vkui`                  | `base` + VKUI 8, навигация Epic/Tabbar на локальном состоянии                              |
| `router` (по умолчанию) | `base` + `@vkma.dev/router` + VKUI, View, панели, модальные окна и popout, управляемые URL |
| `game`                  | Кликер на TypeScript с таймером, паузой и личным рекордом в VK Storage, без React          |

Дальше:

```sh
cd my-app
npm run dev
```

Откройте приложение по адресу из терминала. Панель `/__vkma/` на том же сервере покажет запросы VK Bridge и ответы хоста, когда вы откроете приложение внутри VK.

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

В существующем проекте можно начать с моста:

```sh
npm install @vkma.dev/bridge
# или: pnpm add / yarn add / bun add
```

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");
```

Затем подключите [devtools](/devtools/), чтобы смотреть запросы в панели. Для открытия локального приложения на телефоне используйте [туннель](/tunnel/), а для публикации готовой сборки в хостинге VK настройте [deploy](/deploy/).

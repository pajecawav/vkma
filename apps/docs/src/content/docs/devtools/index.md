---
title: "@vkma.dev/devtools — панель VK Bridge на dev-сервере"
description: "Панель /__vkma/ на вашем dev-сервере: живой диалог с мостом, клиенты и execute."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/devtools` — devtools для VK Mini Apps: панель `/__vkma/` на вашем собственном dev-сервере с живым диалогом VK Bridge (исходящие вызовы `send`, ответы на них, входящие события), реестром подключённых клиентов и execute.

```sh
# Vite:
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe @devframes/vite
# Rsbuild (vite не нужен):
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe
# или: pnpm add -D / yarn add -D / bun add -D
```

`devframe` и `@vkma.dev/bridge` обязательны, они должны быть установлены вместе с пакетом. Остальное необязательно: `vite` с `@devframes/vite` нужны в Vite-режиме, `@rsbuild/core` в Rsbuild-режиме.

```ts
// vite.config.ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools()],
};
```

Одна строка даёт мини-приложению:

- **`/__vkma/`.** Панель на порту самого dev-сервера. Отдельный сервер не нужен.
- **Подмена импортов моста.** Импорты `@vkontakte/vk-bridge`, включая зависимости, ведут на `@vkma.dev/bridge` с журналом событий для devtools. Код приложения менять не нужно. Отключается `alias: false`.
- **Плавающая кнопка (FAB).** Открывает ту же панель оверлеем прямо на странице приложения. Начальное положение настраивается: `vkmaDevtools({ fabPosition: "bottom-left" })` (`bottom-left`, `bottom` или `bottom-right`, по умолчанию `bottom-left`); положение, выбранное в панели, запоминается на origin и побеждает настройку.

## Что вы получаете

- **Timeline.** Журнал трафика моста: каждый вызов `send` открывает группу запроса с ответом внутри (время до ответа, метка ok/error); незапрошенные события VK стоят отдельно. Фильтрация по типу и имени; полезные нагрузки разворачиваются в сворачиваемое JSON-дерево с копированием.
- **Execute.** Отправьте любое событие моста в выбранного клиента прямо из панели; результат вернётся туда же.
- **Клиенты.** Каждый подключённый скрипт страницы (вкладка на компьютере, телефон в локальной сети, iframe, страница вне хоста) с User-Agent, платформой, параметрами запуска.
- **Панель из плавающей кнопки.** Показывает трафик только своей страницы (цветной значок клиента в шапке); перезагрузка страницы сбрасывает её историю.
- **MCP для AI-агентов.** Выключено по умолчанию; включается опцией `mcp`.

## Дальше

- [Vite-плагин](/devtools/vite/) — установка и опции `vkmaDevtools`.
- [Rsbuild-адаптер](/devtools/rsbuild/) — та же панель без Vite.
- [Панель](/devtools/panel/) — журнал событий, execute, клиенты, панель из плавающей кнопки.
- [MCP](/devtools/mcp/) — трафик моста и execute для AI-агентов.
- [Расширение](/devtools/extension/) — та же панель как расширение браузера для Chrome и Firefox.
- [Инспектор](/devtools/inspector/) — панель для телефона, опубликованной версии и чужих мини-приложений.

## Ссылки

- [npm: @vkma.dev/devtools](https://www.npmjs.com/package/@vkma.dev/devtools)

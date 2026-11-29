---
title: "@vkma.dev/create-app — генератор проектов VK Mini App"
description: "Генератор проектов VK Mini App: Vite, мост, devtools и деплой за одну команду."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/create-app` генерирует VK Mini App за одну команду: Vite плюс стек vkma.dev, TypeScript strict по умолчанию.

```sh
npm create @vkma.dev/app my-app
# или: pnpm create @vkma.dev/app my-app · yarn create @vkma.dev/app my-app
# bun: bunx @vkma.dev/create-app my-app
```

## Пресеты

| Пресет                  | Стек                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| `base`                  | React + Vite + `@vkma.dev/bridge`, devtools-панель, деплой, без библиотеки интерфейса        |
| `vkui`                  | `base` + VKUI 8, навигация Epic/Tabbar на локальном состоянии                                |
| `router` (по умолчанию) | `base` + `@vkma.dev/router` + VKUI, `View`, панели, модальные окна и popout, управляемые URL |

Каждое сгенерированное приложение уже содержит:

- `@vkma.dev/bridge` — мост со встроенным журналом событий для devtools
- Vite-плагин devtools и панель `/__vkma/` (журнал событий моста, клиенты, execute)
- `@vkma.dev/deploy`: `vkma-deploy.config.ts`, `npm run deploy`, `npx vkma-deploy login`
- `@vkma.dev/tunnel`: плагин в `vite.config.ts`, выключен по умолчанию — включается явно через `enabled: true` или `npm run tunnel` во втором терминале
- TypeScript strict, `engines`, README, `.gitignore`

В пресеты `vkui` и `router` входит `@vkma.dev/vkui-bridge`: `<VKBridgeConfigProvider>` уже подключён в `main.tsx` и передаёт в VKUI тему хоста, отступы безопасной области, адаптивность и платформу `vkcom`.

## CLI

```
Usage: npm create @vkma.dev/app [path] [flags]

Flags:
  --preset <id>   Пресет (по умолчанию router)
  --pm <id>       Менеджер пакетов: npm | pnpm | yarn | bun
  --no-install    Не устанавливать зависимости
  --no-git        Не инициализировать git
  -V, --version   Версия пакета
  -h, --help      Справка
```

В интерактивном терминале CLI спрашивает недостающее; с флагами работает полностью неинтерактивно (подходит для CI).

## Свежесть шаблонов

Версии зависимостей в шаблонах обновляются автоматически, и при каждом создании проекта ставятся актуальные версии; в `package.json` проекта они записываются диапазонами с `^`.

## Дальше

- [Пресеты](/create-app/presets/) — что генерирует каждый и кому он подходит
- [CLI](/create-app/cli/) — флаги, интерактивный и CI-режим
- [Структура приложения](/create-app/structure/) — дерево файлов, скрипты, конфиги

## Ссылки

- [npm: @vkma.dev/create-app](https://www.npmjs.com/package/@vkma.dev/create-app)

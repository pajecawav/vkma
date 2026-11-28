---
title: "@vkma.dev/deploy — деплой VK Mini Apps в хостинг VK"
description: "Деплой VK Mini Apps в хостинг VK из CLI: init создаёт конфиг, login авторизует, deploy публикует сборку."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/deploy` — CLI и библиотека деплоя для хостинга [VK Mini Apps](https://vk.ru/mini-apps).

```sh
npx @vkma.dev/deploy        # или: pnpm dlx / yarn dlx / bunx
vkma-deploy                 # деплой по конфигу в проекте
```

## Совместимость

`vkma-deploy` работает с тем, что уже настроил `@vkontakte/vk-miniapps-deploy`:

- если нового конфига нет, читает `vk-hosting-config.json`
- читает переменные окружения `MINI_APPS_ACCESS_TOKEN`, `MINI_APPS_APP_ID`, `MINI_APPS_ENVIRONMENT` и `CI_URLS`, объявлять их устаревшими не планируется
- узнаёт токен, который сохранил `@vkontakte/vk-miniapps-deploy`, так что входить заново не нужно

## Быстрый старт

```sh
npm install -D @vkma.dev/deploy
# или: pnpm add -D / yarn add -D / bun add -D
npx vkma-deploy init          # создать vkma-deploy.config.ts (интерактивно)
npx vkma-deploy login         # разовая авторизация в браузере
npx vkma-deploy --dry-run     # проверить конфиг и собрать без загрузки
npx vkma-deploy               # деплой
```

`init` не трогает существующий конфиг (указывает на файл для правки), импортирует значения из старого `vk-hosting-config.json`, если он лежит в текущей директории (токен в новый файл не копируется никогда), и спрашивает только недостающее. В CI передавай значения флагами: `npx vkma-deploy init --app-id 42 --endpoints mobile,web`.

## Конфигурация

Поиск идёт вверх от текущей директории; на каждом уровне побеждает первый найденный файл (ближайший файл важнее, чем тип файла). Конфиги не объединяются: работает один файл.

1. `vkma-deploy.config.{ts,mts,js,mjs,json}` (предпочтительно)
2. `vk-hosting-config.json` (старый формат, snake_case, поля переносятся автоматически, об игнорируемых выводится предупреждение)

TypeScript-конфиги работают без лишних зависимостей (нативный type stripping, Node >= 22.18):

```ts
// vkma-deploy.config.ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    appId: 42,
    staticPath: "./build",
    environment: "both", // "dev" | "production" | "both"
});
```

JSON-конфиги получают автодополнение через `$schema`:

```jsonc
// vkma-deploy.config.json
{
    "$schema": "https://unpkg.com/@vkma.dev/deploy/schema/vkma-deploy.config.schema.json",
    "appId": 42,
    "staticPath": "./build",
}
```

## Дальше

- [CLI](/deploy/cli/) — команды, флаги, вопросы, коды завершения.
- [Конфигурация](/deploy/config/) — все поля конфига и старый формат.
- [Переменные окружения и CI](/deploy/env-and-ci/) — переменные окружения, деплой в CI, прокси.

## Ссылки

- [npm: @vkma.dev/deploy](https://www.npmjs.com/package/@vkma.dev/deploy)

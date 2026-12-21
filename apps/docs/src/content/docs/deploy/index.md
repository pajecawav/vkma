---
title: "Деплой VK Mini Apps в хостинг ВКонтакте"
description: "Как собрать и опубликовать VK Mini App через vkma-deploy, проверить URL внутри ВКонтакте и перейти с vk-miniapps-deploy."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/deploy` публикует сборку приложения в хостинге [VK Mini Apps](https://vk.ru/mini-apps). Пакет можно запускать из терминала или использовать как библиотеку.

## Быстрый старт

Нужны Node.js 22.18 или новее и созданное мини-приложение VK.

```sh
npm install -D @vkma.dev/deploy
# или: pnpm add -D / yarn add -D / bun add -D
npx vkma-deploy init
npx vkma-deploy login
```

`init` спросит ID приложения и создаст `vkma-deploy.config.ts`. `login` откроет браузер для авторизации и сохранит токен локально. Не добавляйте токен в репозиторий.

Соберите приложение, проверьте архив и опубликуйте его:

```sh
npm run build
npx vkma-deploy --dry-run
npx vkma-deploy
```

CLI публикует готовую сборку, а не собирает приложение. `--dry-run` проверяет конфиг и создаёт архив без загрузки. Перед публикацией CLI покажет план и спросит, переключать ли адреса приложения на новую версию.

После загрузки проверьте, что URL новой сборки появился в разделе [«Настройки → Размещение»](https://dev.vk.ru/ru/mini-apps/settings/general/placement) для нужной платформы и окружения. Для проверки режима разработки откройте ссылку на мини-приложение из кабинета под аккаунтом администратора. Если вы оставили в dev-настройках адрес туннеля, VK продолжит открывать его вместо загруженной сборки.

## Конфигурация

Для Vite-проекта со сборкой в `dist/`:

```ts
// vkma-deploy.config.ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    appId: 42,
    staticPath: "./dist",
    endpoints: {
        mobile: "index.html",
        mvk: "index.html",
        web: "index.html",
    },
    environment: "both",
});
```

Замените `42` на ID своего приложения. `endpoints` задаёт входной файл для каждой платформы. Оставьте только нужные платформы, но хотя бы одну.

`environment: "both"` публикует сборку в dev и production. Для одного окружения укажите `"dev"` или `"production"`.

Все поля, JSON-формат и порядок поиска файлов описаны в [конфигурации](/deploy/config/).

## Переход с официального CLI

Если вы использовали [официальный `@vkontakte/vk-miniapps-deploy`](https://github.com/VKCOM/vk-miniapps-deploy), можно начать без переноса настроек. CLI читает `vk-hosting-config.json`, переменные `MINI_APPS_*` и сохранённый токен официального пакета.

Команда `init` перенесёт настройки из старого файла в текущем каталоге, но не скопирует токен. Существующий новый конфиг она не перезаписывает.

## Деплой в CI

Передайте токен через `VKMA_ACCESS_TOKEN` и явно задайте, какие адреса обновлять:

```sh
npx vkma-deploy --update-prod --no-update-dev
```

Без явных настроек обновления URL неинтерактивный запуск завершится ошибкой. Пример настройки CI есть в разделе [«Переменные и CI»](/deploy/env-and-ci/).

## Деплой из Node.js

После сборки вызовите `deploy()` из своего скрипта. Без аргументов функция ищет [конфиг](/deploy/config/) начиная с текущего каталога. Для авторизации подойдёт токен из `VKMA_ACCESS_TOKEN` или сохранённый через `vkma-deploy login`.

Этот скрипт использует конфиг проекта, но публикует сборку только в dev и обновляет только dev-адреса:

```js
// deploy.mjs
import { deploy } from "@vkma.dev/deploy";

const result = await deploy(undefined, {
    overrides: { environment: "dev", updateDev: true, updateProd: false },
    onEvent(event) {
        console.log(event.type);
    },
});

console.log(result.urls.dev);
```

Запустите `node deploy.mjs` из корня проекта. Для проверки без загрузки добавьте `dryRun: true` рядом с `overrides`.

Вместо `undefined` можно передать путь к каталогу проекта или объект конфигурации. Библиотека не задаёт вопросов в терминале. Если VK запросит код подтверждения, его можно вернуть из асинхронной функции `confirmCode` во втором аргументе `deploy()`.

## Дальше

- [Команды и флаги CLI](/deploy/cli/)
- [Конфигурация и старый формат](/deploy/config/)
- [Переменные окружения, CI и прокси](/deploy/env-and-ci/)
- [Скиллы для деплоя из терминала и CI](/mcp/#vkma-deploy)

## Ссылки

- [npm: @vkma.dev/deploy](https://www.npmjs.com/package/@vkma.dev/deploy)

---
title: "Конфигурация vkma-deploy"
description: "Поля vkma-deploy.config.ts и поиск файла конфига вверх по дереву каталогов."
sidebar:
    order: 2
    label: "Конфигурация"
---

## Поиск файла

CLI ищет конфиг в текущем каталоге, затем в родительских. Использует первый найденный файл и не объединяет настройки из нескольких файлов. В одном каталоге новый формат имеет приоритет над старым:

1. `vkma-deploy.config.{ts,mts,js,mjs,json}` (предпочтительно)
2. `vk-hosting-config.json` (старый формат, [ниже](#старый-формат-vk-hosting-configjson))

`--config <path>` задаёт файл явно, минуя поиск (команда `init` его не поддерживает).

Для TypeScript-конфига нужен Node.js 22.18 или новее:

```ts
// vkma-deploy.config.ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    appId: 42,
    staticPath: "./build",
    endpoints: { mobile: "index.html", web: "index.html" },
    environment: "both",
});
```

JSON-конфиги получают автодополнение через `$schema`:

```jsonc
{
    "$schema": "https://unpkg.com/@vkma.dev/deploy/schema/vkma-deploy.config.schema.json",
    "appId": 42,
    "staticPath": "./build",
    "endpoints": { "mobile": "index.html", "web": "index.html" },
}
```

## Поля

| Поле              | Тип                                     | По умолчанию                             | Что делает                                                                                 |
| ----------------- | --------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| `appId`           | integer >= 1                            | — (обязательно)                          | ID мини-приложения; или `VKMA_APP_ID` / `MINI_APPS_APP_ID`                                 |
| `staticPath`      | string                                  | — (без `bundle`)                         | Директория сборки, которую архивируют и загружают, например `"./build"`                    |
| `bundle`          | string                                  | —                                        | Готовый `.zip`; архив не создаётся, с `staticPath` несовместим                             |
| `endpoints`       | `{ mobile?, mvk?, web? }`, минимум один | — (обязательно)                          | Входные файлы по платформам; проверяются и отправляются только заданные                    |
| `environment`     | `"dev"` \| `"production"` \| `"both"`   | `"both"`                                 | Целевое окружение                                                                          |
| `updateProd`      | boolean                                 | — (см. [CLI](/deploy/cli/#политика-url)) | Переключать продакшн-URL; независимо от `updateDev`                                        |
| `updateDev`       | boolean                                 | —                                        | Переключать dev-URL; те же правила незаданного значения                                    |
| `testGroupName`   | string                                  | —                                        | Деплой в именованную тестовую группу (только dev)                                          |
| `accessToken`     | string                                  | —                                        | Токен; лучше переменная окружения или `vkma-deploy login`, чем коммит                      |
| `proxy`           | string (`http(s)://…`)                  | —                                        | HTTP(S)-прокси для всего трафика CLI; подробности в [Переменные и CI](/deploy/env-and-ci/) |
| `apiHost`         | string                                  | `"https://api.vk.ru/method/"`            | Базовый URL VK API                                                                         |
| `oauthHost`       | string                                  | `"https://oauth.vk.ru/"`                 | Базовый URL OAuth                                                                          |
| `apiVersion`      | string                                  | `"5.199"`                                | Версия VK API                                                                              |
| `oauthClientId`   | integer                                 | `6670517`                                | OAuth-клиент device flow                                                                   |
| `queueTimeoutSec` | integer                                 | `600`                                    | Предельное время ожидания очереди хостинга, секунды                                        |

Укажите хотя бы одну платформу в `endpoints`. Входные файлы должны существовать в каталоге сборки, иначе CLI остановит публикацию.

## Валидация

Неизвестные поля приводят к ошибке. Например, в новом конфиге нужно писать `staticPath`, а не `static_path`. Для подсказок в TypeScript используйте `defineDeployConfig`, в JSON добавьте `$schema`.

## Старый формат vk-hosting-config.json

CLI читает старый файл без ручного переноса настроек. Неподдерживаемые поля выводятся в предупреждениях:

| Поле старого формата | Куда переносится | Примечание                             |
| -------------------- | ---------------- | -------------------------------------- |
| `app_id`             | `appId`          |                                        |
| `static_path`        | `staticPath`     |                                        |
| `endpoints`          | `endpoints`      |                                        |
| `access_token`       | `accessToken`    |                                        |
| `bundleFile`         | `bundle`         |                                        |
| `update_prod`        | `updateProd`     | `0`/`1`/boolean                        |
| `update_dev`         | `updateDev`      |                                        |
| `test_group_name`    | `testGroupName`  |                                        |
| `api_host`           | `apiHost`        |                                        |
| `oauth_host`         | `oauthHost`      |                                        |
| `noprompt`           | —                | Игнорируется; эквивалент — `--yes`     |
| `debug`              | —                | Игнорируется; эквивалент — `--verbose` |
| `proxy_url`          | —                | Не поддерживается; используйте `proxy` |
| `expires_in`         | —                | Игнорируется                           |

## Приоритет и проверка

Флаги CLI имеют приоритет над переменными окружения, затем идут конфиг и значения по умолчанию.

Проверьте итоговые настройки перед публикацией:

```sh
npx vkma-deploy config
```

Команда показывает источник каждого значения и предупреждения. Токен в выводе скрыт.

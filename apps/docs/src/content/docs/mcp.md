---
title: "Как подключить MCP и скиллы для VK Mini Apps и VK Games"
description: "Настройте VK Dev MCP, VKUI MCP и devtools в Cursor, Claude Code или Codex. Проверьте сохранение прогресса в HTML5-игре и ответы VK Bridge."
sidebar:
    label: "MCP и скиллы"
---

Почему игра теряет прогресс после перезапуска, а мини-приложение показывает инициалы вместо фото? Через MCP (Model Context Protocol) ИИ-агент может сверить код с документацией ВКонтакте и проверить, что на самом деле ответил VK Bridge.

| Сервер                                             | Что проверит агент                                              | Исходники                                                                             |
| -------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [VK Dev MCP](https://dev.vk.ru/ru/development/mcp) | Методы VK API и VK Bridge, параметры и ограничения на dev.vk.ru | [VK Dev Agent Kit](https://github.com/VKCOM/vk-dev-agent-kit)                         |
| [VKUI MCP](https://vkui.io/overview/agents/#mcp)   | Свойства компонентов, хуки и примеры для вашей версии VKUI      | [@vkontakte/vkui-mcp](https://github.com/VKCOM/VKUI/tree/master/packages/vkui-mcp)    |
| [MCP в devtools](/devtools/mcp/)                   | Запросы и ответы VK Bridge в запущенном приложении              | [@vkma.dev/devtools](https://github.com/pajecawav/vkma/tree/master/packages/devtools) |

Для готовой [HTML5-игры](/publish-vk-html5-game/) можно оставить свой движок. Добавьте `vk-dev-mcp` в конфиг агента и переходите к [проверке игры](#как-проверить-игру-для-vk-games). Пресет `create-app` и VKUI для этого не нужны.

## Новый проект с create-app

Установите Node.js 22.18 или новее и создайте проект с двумя серверами документации:

```sh
npm create @vkma.dev/app my-app -- --preset router --mcp
```

В интерактивном режиме можно опустить `--mcp` и ответить **Yes** на вопрос о MCP. В корне `my-app` появится `.mcp.json`. Состав зависит от [пресета](/create-app/presets/):

- `base` и `game` — только `vk-dev-mcp`;
- `vkui` и `router` — `vk-dev-mcp` и `vkui`.

Серверы документации запускает MCP-клиент. В `AGENTS.md` генератор подсказывает агенту, как применять примеры VK с установленными пакетами `@vkma.dev/*`. Доступ к запущенному приложению через devtools включается отдельно.

## Как включить devtools MCP

В шаблоне `create-app` панель работает, а доступ агента к ней выключен (`mcp: false`). Для локальной отладки без туннеля укажите `vkmaDevtools({ mcp: true })` в `vite.config.ts` и запустите `npm run dev`. В существующем проекте сначала [подключите плагин Vite](/devtools/vite/).

Сервер `vkma` работает вместе с Vite. В примерах ниже он доступен на порту `5173`. Если Vite выбрал другой порт, замените его в адресе и заголовке `Origin`. При ошибке `403` проверьте, что клиент отправляет этот заголовок и подключается локально.

Через devtools агент может и читать журнал, и вызывать методы от имени приложения. Если открываете приложение через публичный туннель, прежде чем запускать его, [настройте авторизацию по токену](/devtools/mcp/#режимы-доверия) или выключите MCP в плагине.

## Настройка Cursor и Claude Code

В [Claude Code](https://code.claude.com/docs/en/mcp) используйте `.mcp.json` в корне проекта, в [Cursor](https://cursor.com/docs/context/mcp) — `.cursor/mcp.json`. Если файл уже есть, добавьте только недостающие записи в `mcpServers`: `create-app` сохраняет существующий `.mcp.json`.

Ниже конфиг всех трёх серверов. Уберите `vkma`, если не включали MCP в devtools, и `vkui`, если не используете VKUI. В `VKUI_VERSION` укажите установленную версию `@vkontakte/vkui`, например `8.4.0`.

```json
{
    "mcpServers": {
        "vk-dev-mcp": {
            "type": "stdio",
            "command": "npx",
            "args": ["-y", "@vkontakte/dev-mcp@latest", "serve"]
        },
        "vkui": {
            "type": "stdio",
            "command": "npx",
            "args": ["-y", "@vkontakte/vkui-mcp@1.1.0"],
            "env": { "VKUI_VERSION": "8.4.0" }
        },
        "vkma": {
            "type": "http",
            "url": "http://localhost:5173/__vkma/__mcp",
            "headers": { "Origin": "http://localhost:5173" }
        }
    }
}
```

## Настройка Codex

В [Codex](https://developers.openai.com/codex/extend/mcp/) добавьте нужные секции в `.codex/config.toml` доверенного проекта или в `~/.codex/config.toml` для всех проектов:

```toml
[mcp_servers.vk-dev-mcp]
command = "npx"
args = ["-y", "@vkontakte/dev-mcp@latest", "serve"]

[mcp_servers.vkui]
command = "npx"
args = ["-y", "@vkontakte/vkui-mcp@1.1.0"]
env = { VKUI_VERSION = "8.4.0" }

[mcp_servers.vkma]
url = "http://localhost:5173/__vkma/__mcp"
http_headers = { Origin = "http://localhost:5173" }
```

Чтобы сохранить настройки devtools без подключения, добавьте `enabled = false` в секцию `[mcp_servers.vkma]`. Когда включите сервер в Vite, замените значение на `true`.

## Вход через VK ID

Откройте проект в агенте и попросите:

> Через VK Dev MCP найди русскую документацию по VKWebAppGetUserInfo. Какие поля ответа содержат ссылки на фотографии пользователя? Дай ссылку на статью.

При первом обращении к документации агент вызовет `vk_auth_login`. Откройте ссылку в браузере, подтвердите доступ через VK ID и попросите агента продолжить. Сервер сохраняет авторизацию в системном хранилище. Токен в `.mcp.json` не нужен.

В истории инструментов ищите `vk_docs_search` для поиска и `vk_docs_get_page` для чтения статьи. Если агент уже знает адрес, он может сразу прочитать страницу. Если вход не завершился, попросите проверить `vk_auth_status`. Смена аккаунта и ошибки входа разобраны в [инструкции VK](https://dev.vk.ru/ru/development/mcp).

## Пример: почему в профиле нет фотографии

В пресете `router` откройте вкладку «Профиль». При первом подключении к [панели devtools](/devtools/panel/) подтвердите браузер одноразовым кодом из терминала. Чтобы получить реальный ответ хоста, [запустите приложение внутри VK](/create-vk-mini-app/). В обычной вкладке браузера можно проверить, как интерфейс работает без ответа.

Продолжите диалог с агентом:

> Покажи список клиентов devtools и дождись моего выбора. Найди последнюю отправку VKWebAppGetUserInfo и связанный ответ, не повторяя запрос. Сравни названия полей с документацией VK, не выводи личные данные. Через VKUI MCP проверь свойства Avatar и предложи, как показать фото, сохранив инициалы на случай ошибки.

Как проверить выводы агента:

1. В `vkma:mcp-query-events` агент ищет `kind: "send"` и `name: "VKWebAppGetUserInfo"`, затем передаёт `seq` отправки в `vkma:mcp-get-request` как `requestSeq`. Статус `unanswered-observed` означает, что в журнале нет ответа. Сам по себе он не доказывает таймаут.
2. В `src/panels/profile/profile.panel.ts` загрузчик ждёт до 1500 мс и при ошибке возвращает `user: null`. В этом случае на экране будет многоточие.
3. Даже если фотография пришла, `profile.ui.tsx` выводит в `Avatar` только инициалы. Попросите вызвать `get_component_metadata` и `get_examples` с `name: "Avatar"` на сервере `vkui`, чтобы подобрать способ передать изображение для установленной версии.

## Как установить официальные скиллы VK Mini Apps

Скилл задаёт порядок работы над задачей. Например, `vk-mini-apps-sdk-integration` помогает проверить запуск, а `vk-mini-apps-moderation-precheck` — подготовиться к модерации. Весь [набор скиллов VK](https://github.com/VKCOM/vk-dev-agent-kit/tree/master/packages/dev-skills) доступен через VK Dev MCP, если клиент поддерживает **Skills over MCP**.

Если агент видит инструменты документации, но не видит скиллы, установите их отдельно. Для установщика нужен Node.js 22.20 или новее. Выполните в каталоге проекта и выберите агента и нужные скиллы:

```sh
npx skills add https://github.com/VKCOM/vk-dev-agent-kit
```

У VKUI есть [отдельные скиллы](https://vkui.io/overview/agents/#skills) для установки, поиска документации и миграции с v7 на v8:

```sh
npx skills add https://vkui.io
```

## Как проверить игру для VK Games

В [инструкции VK по интеграции Game SDK](https://github.com/VKCOM/vk-dev-agent-kit/blob/master/packages/dev-skills/vk-mini-apps-sdk-integration/references/games.md) есть проверки для игр: от сохранения прогресса до звука при сворачивании. Начните с конкретного действия игрока:

> Используй vk-mini-apps-sdk-integration. Найди, где игра сохраняет пройденный уровень и откуда читает его при запуске. Через VK Dev MCP проверь документацию по хранилищу. Объясни, смогу ли я продолжить игру на другом телефоне под тем же аккаунтом VK.

Если игра использует VK Bridge для хранения прогресса, пройдите уровень и проверьте в [журнале devtools](/devtools/panel/) запрос `VKWebAppStorageSet` и ответ на него. Откройте игру на другом устройстве и найдите `VKWebAppStorageGet`. Сравните ключи записи и чтения. Если игра сохраняет данные на своём сервере, проверяйте запросы к нему.

Для [игры с рекламой](https://dev.vk.ru/ru/games/monetization/ad/overview) попросите `vk-mini-apps-monetization` проверить, что за один просмотр игрок получит награду только один раз, даже если событие придёт повторно.

Перед отправкой игры в каталог:

> Используй vk-mini-apps-moderation-precheck. Проверь HTML5-игру перед модерацией в VK Games. Для каждого замечания укажи файл и требование VK. Отдельно перечисли, что мне нужно проверить на телефоне.

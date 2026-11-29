---
title: "MCP в devtools: инструменты для AI-агентов"
description: "Инструменты vkma:mcp-state и vkma:mcp-execute для AI-агентов на /__vkma/__mcp."
sidebar:
    order: 4
    label: "MCP"
---

Панель умеет отдавать свои данные AI-агентам (OpenCode, Claude Code и любой MCP-клиент) через MCP-сервер на вашем dev-сервере. Сервер MCP выключен по умолчанию. Включайте, только если он нужен:

```ts
vkmaDevtools({ mcp: true }); // или vkmaDevtoolsRsbuild({ mcp: true })
```

Сервер доступен по адресу `<base>__mcp`, по умолчанию `http://localhost:5173/__vkma/__mcp` (транспорт Streamable HTTP). Источник данных тот же, что у [панели](/devtools/panel/): агенты видят ровно то, что видите вы.

## Режимы доверия

Опция `mcp: true` включает две проверки:

1. **Origin обязателен.** Запрос без заголовка `Origin` получает 403. С Origin он должен быть loopback (`localhost`, `127.0.0.1`, `::1`). Это защита от DNS-rebinding: не-браузерный MCP-клиент обязан послать Origin явно.
2. **Локальный адрес.** Соединение должно прийти с вашей машины (адрес проверяется на сервере, подделать его нельзя).

Для туннеля и локальной сети расширьте доверие объектом вместо `true`:

```ts
vkmaDevtools({
    mcp: {
        allowedOrigins: ["https://my-tunnel.example"], // принимать также этот Origin
        authorization: "Bearer <ваш-токен>", // проверить личность вызывающего
    },
});
```

- `allowedOrigins` — список принимаемых Origin сверх локального адреса; `false` выключает проверку Origin целиком (не рекомендуется).
- `authorization` — токен из заголовка `Authorization: Bearer …` (или функция проверки). Проверляется после заголовка `Origin`: неверный или отсутствующий токен даёт 401 с `WWW-Authenticate: Bearer`. Вызывающий с верным токеном может подключаться не только с локального адреса.

Поле `path` (по умолчанию `__mcp`) меняет последний сегмент адреса, `instructions` добавляет агенту подсказку в `initialize`.

## Подключение агента

В конфиг MCP-клиента добавьте сервер с заголовками; `Authorization` нужен только если задан токен:

```json
{
    "mcpServers": {
        "vkma": {
            "url": "http://localhost:5173/__vkma/__mcp",
            "headers": {
                "Origin": "http://localhost:5173",
                "Authorization": "Bearer <ваш-токен>"
            }
        }
    }
}
```

## Инструменты

- **`vkma:mcp-state`** (read). Подключённые клиенты (платформа, URL, online) и последние 500 событий моста, новые в конце. Полезные нагрузки приводятся к обычному JSON.
- **`vkma:mcp-execute`** (action). Выполняет метод VK Bridge на клиенте и ждёт результат. Вход: `{ "clientId": "…", "name": "VKWebAppGetUserInfo", "params": {} }`. `clientId` и `name` обязательны, id бери из `vkma:mcp-state`. Изменяет состояние работающего приложения.

Типовой сценарий: агент читает `vkma:mcp-state`, находит нужного клиента и воспроизводит или проверяет вызовы через `vkma:mcp-execute`, не открывая браузер.

При `hub: true` (см. [Vite DevTools dock](/devtools/vite/#vite-devtools-dock)) сервер MCP доступен по адресу `/__devtools/__mcp`, опция `mcp` игнорируется.

## Дальше

- [Панель](/devtools/panel/) — те же данные для человека.
- [Vite-плагин](/devtools/vite/) и [Rsbuild-адаптер](/devtools/rsbuild/) — установка.

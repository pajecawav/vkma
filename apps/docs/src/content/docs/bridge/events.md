---
title: "События VK Bridge: send, subscribe и сопоставление ответов"
description: "Как send получает ответ и ошибки и как подписываться на события хоста."
sidebar:
    order: 1
    label: "События и подписки"
---

`send` — это запрос-ответ: вы вызываете метод, хост отвечает событием `Result` или `Failed`. `subscribe` — поток входящих: всё, что хост присылает, включая ответы на `send`.

## send

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");
// user: UserInfo — id, first_name, photo_100, …
```

Типы приходят из каталога [`@vkma.dev/bridge-schema`](/bridge-schema/): параметры берутся из `RequestPropsMap`, ответ из `ReceiveDataMap`. Метод без ответной стороны в каталоге (например, `VKWebAppLibverifyCheck`) возвращает `Promise<void>`.

## Ответ

Промис `send` выполняется телом `Result`-события и отклоняется телом `Failed`-события. Ответ, которого никто не ждёт, остаётся обычным событием: он приходит в `subscribe`, а промисы не трогает.

## Ошибки

Отклонение — не `Error`, а тело `Failed`-события. Различай случаи по `error_type`:

```ts
import type { ErrorData } from "@vkma.dev/bridge";

try {
    await bridge.send("VKWebAppGetUserInfo");
} catch (failed) {
    const data = failed as ErrorData;
    switch (data.error_type) {
        case "client_error": // data.error_data.error_reason
            break;
        case "api_error": // data.error_data.error_msg, error_code
            break;
        case "auth_error": // data.error_data.error_reason
            break;
    }
}
```

Если ответ не пришёл вообще, промис висит вечно. Добавьте [`timeout` или `signal`](/bridge/send-options/).

## subscribe

Каждое входящее событие, включая ответы на `send`. Формат — `event.detail.type` / `event.detail.data`, данные приходят как есть:

```ts
const off = bridge.subscribe(event => {
    switch (event.detail.type) {
        case "VKWebAppUpdateConfig":
            // event.detail.data.appearance: "light" | "dark"
            break;
        case "VKWebAppLocationChanged":
            // event.detail.data.location: string
            break;
    }
});

off(); // отписка
```

`subscribe` возвращает функцию отписки; есть и классический `bridge.unsubscribe(listener)`. Обработчик может отписаться прямо внутри вызова.

## Что чем обрабатывать

- Нужен ответ — `send`: `VKWebAppGetUserInfo`, `VKWebAppStorageGet`, `VKWebAppShowWallPostBox` (промис выполняется, когда пользователь закрыл окно).
- Хост сообщает сам — `subscribe`: `VKWebAppUpdateConfig`, `VKWebAppLocationChanged`, `VKWebAppAudioPaused`, `VKWebAppUpdateInsets`.

Ответы на `send` приходят и в `subscribe`. Если пишете общий обработчик, отфильтруйте их по типу события: `…Result` и `…Failed`.

Что происходит с каждым событием по пути, видно в [журнале событий](/bridge/tap/). Он записывает и запросы, и ответы, и события.

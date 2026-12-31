---
title: "События VK Bridge: send, subscribe и сопоставление ответов"
description: "Как send получает ответ и ошибки и как подписываться на события хоста."
sidebar:
    order: 1
    label: "События и подписки"
---

Используйте `send`, чтобы вызвать метод хоста и дождаться ответа. Используйте `subscribe`, чтобы реагировать на входящие события, например смену темы.

## send

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");
// user имеет тип UserInfo.
```

TypeScript проверяет параметры и выводит тип ответа. Если каталог не описывает данные ответа для метода, результат имеет тип `Promise<void>`.

### Ответ

При успехе `send` возвращает данные ответа, без обёртки события. Ошибку хоста обработайте через `try/catch`.

### Ошибки

Хост возвращает ошибку как объект с `error_type` и `error_data`, а не как экземпляр `Error`:

```ts
try {
    await bridge.send("VKWebAppGetUserInfo");
} catch (failed) {
    if (typeof failed === "object" && failed !== null && "error_type" in failed) {
        console.error("Ошибка хоста", failed);
    } else {
        console.error("Не удалось выполнить запрос", failed);
    }
}
```

Без ответа `send` продолжает ждать. Добавьте [`timeout` или `signal`](/bridge/send-options/), чтобы ограничить ожидание. Ошибки таймаута и отмены имеют тип `Error`.

## subscribe

Обработчик получает имя события в `event.detail.type` и данные в `event.detail.data`:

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

Вызовите возвращённую функцию при удалении компонента или завершении работы с подпиской. Также доступен `bridge.unsubscribe(listener)`.

## Что чем обрабатывать

| Задача                                               | Метод       |
| ---------------------------------------------------- | ----------- |
| Получить данные пользователя или прочитать хранилище | `send`      |
| Открыть окно публикации и дождаться результата       | `send`      |
| Узнать о смене темы, адреса или отступов             | `subscribe` |

Ответы на `send` приходят и в `subscribe`. Если пишете общий обработчик, отфильтруйте их по типу события: `…Result` и `…Failed`.

Для отладки запросов и ответов используйте [журнал событий](/bridge/tap/).

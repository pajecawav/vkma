---
title: "Параметры send: таймауты и отмена через AbortSignal"
description: "Третий аргумент send: timeout, AbortSignal и что происходит с опоздавшим ответом."
sidebar:
    order: 2
    label: "Таймауты и отмена"
---

Третий аргумент `send` ограничивает ожидание ответа. Без него промис, на который хост не ответил, не завершается никогда.

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppGetUserInfo", undefined, {
    timeout: 5000,
    signal: controller.signal,
});
```

## Опции

| Опция     | Тип           | Эффект                                    |
| --------- | ------------- | ----------------------------------------- |
| `timeout` | `number`      | Отклонение через N миллисекунд без ответа |
| `signal`  | `AbortSignal` | Отклонение в момент `abort()`             |

Обе опции независимы, работают вместе или по одной.

## timeout

Отклонение — `Error` с именем `TimeoutError` и сообщением вида `VK Bridge send "VKWebAppGetUserInfo" timed out after 5000ms`:

```ts
try {
    await bridge.send("VKWebAppGetUserInfo", undefined, { timeout: 5000 });
} catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
        // хост не ответил за 5 секунд
    }
}
```

## signal

Отмена через `AbortController` покрывает закрытие окна, уход с экрана, потерю сети:

```ts
const controller = new AbortController();
const user = bridge.send("VKWebAppGetUserInfo", undefined, { signal: controller.signal });
controller.abort(); // промис отклоняется сразу
```

Отклонение — `Error` с именем `AbortError`. Сигнал, для которого уже вызван `abort()`, отклоняет вызов до отправки: вызов не попадает ни в транспорт, ни в [журнал событий](/bridge/tap/).

## Опоздавший ответ

`timeout` и `abort` срабатывают даже для вызовов без `request_id` (например, при [`inject: false`](/bridge/instances/), если свой `request_id` не передан). После отклонения ожидание снято: когда ответ всё же приходит, промис уже завершён, и ответ приходит как обычное событие, в `subscribe` и в журнал событий с `kind: "event"`. Второго отклонения не будет.

## Повторы

Встроенных повторов нет. Промис заканчивается на первом исходе. Оберни сам:

```ts
import bridge, { type UserInfo } from "@vkma.dev/bridge";

async function getUserInfoWithRetry(attempts = 2): Promise<UserInfo> {
    for (let i = 0; i <= attempts; i++) {
        try {
            return await bridge.send("VKWebAppGetUserInfo", undefined, { timeout: 3000 });
        } catch (error) {
            if (i === attempts || (error instanceof Error && error.name === "AbortError")) {
                throw error;
            }
        }
    }
    throw new Error("unreachable");
}
```

Учитывай, что хост мог получить и выполнить первый вызов. Повтор выполняет метод повторно. Для неидемпотентных методов (платежи, посты) решай на стороне хоста, а не повторами.

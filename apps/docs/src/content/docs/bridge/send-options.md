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

const controller = new AbortController();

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

### timeout

Если время ожидания истекло, `send` отклоняется с `Error`, у которого `name` равен `"TimeoutError"`:

```ts
try {
    await bridge.send("VKWebAppGetUserInfo", undefined, { timeout: 5000 });
} catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
        // хост не ответил за 5 секунд
    }
}
```

### signal

Вызовите `abort()`, когда ответ больше не нужен, например при уходе с экрана:

```ts
const controller = new AbortController();
const request = bridge.send("VKWebAppGetUserInfo", undefined, { signal: controller.signal });
controller.abort();

try {
    await request;
} catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
        console.log("Ожидание отменено");
    }
}
```

При отмене `send` отклоняется с `Error`, у которого `name` равен `"AbortError"`. Если сигнал уже отменён, мост не отправит запрос.

## Опоздавший ответ

Таймаут и отмена прекращают ожидание, но не отменяют действие, которое уже выполняет хост. Поздний ответ не изменит результат промиса. Он поступит в `subscribe` и [журнал событий](/bridge/tap/) как событие с `kind: "event"`.

## Повторы

Мост не повторяет запросы автоматически. Повторный `send` снова вызывает метод хоста.

Не повторяйте платежи, публикации и другие действия с побочными эффектами только из-за таймаута. Хост мог выполнить первый запрос, даже если ответ не пришёл. Сначала проверьте результат действия.

---
title: "Расширение каталога VK Bridge через declare module"
description: "Расширение трёх карт через declare module: свои методы, события без запроса и правила слияния."
sidebar:
    order: 1
    label: "Расширение каталога"
---

Если вы разрабатываете собственный хост, добавьте типы его методов и событий через `declare module`. Объявления изменяют только типы. Обработку запросов и отправку ответов нужно реализовать в хосте.

## Куда положить объявление

Создайте файл `.d.ts`, который входит в `include` вашего `tsconfig.json`. Импорт в начале файла нужен, чтобы TypeScript расширил существующий модуль, а не объявил его заново:

```ts
// src/bridge-catalogue.d.ts
import "@vkma.dev/bridge-schema";

declare module "@vkma.dev/bridge-schema" {
    interface RequestPropsMap {
        MyAppBackendCall: {
            path: string;
            body?: Record<string, unknown>;
        };
    }
    interface ReceiveDataMap {
        MyAppBackendCall: { status: number; payload: unknown };
    }
    interface ReceiveEventMap {
        MyAppBackendCall: {
            result: "MyAppBackendCallResult";
            failed: "MyAppBackendCallFailed";
        };
    }
}
```

## Что делает каждая карта

| Карта             | Ключ                       | Что даёт                                                   |
| ----------------- | -------------------------- | ---------------------------------------------------------- |
| `RequestPropsMap` | Имя метода                 | Типизирует параметры и делает имя отправляемым в `send`    |
| `ReceiveDataMap`  | Имя метода или имя события | Типизирует ответ `send` и данные события в `subscribe`     |
| `ReceiveEventMap` | Имя метода                 | Соответствие: имена событий `Result` и `Failed` для метода |

Для ответа на запрос используйте в `ReceiveDataMap` имя метода, например `VKWebAppGetUserInfo`. Для события без запроса используйте имя самого события.

В примере приложение вызывает `MyAppBackendCall`. Ваш хост должен ответить событием `MyAppBackendCallResult` или `MyAppBackendCallFailed`.

## Событие без запроса

Хост сообщает сам, без `send`. Добавьте одну запись в `ReceiveDataMap`:

```ts
import "@vkma.dev/bridge-schema";

declare module "@vkma.dev/bridge-schema" {
    interface ReceiveDataMap {
        MyAppSyncUpdate: { revision: number };
    }
}
```

Теперь TypeScript определяет тип данных по имени события:

```ts
bridge.subscribe(event => {
    if (event.detail.type === "MyAppSyncUpdate") {
        // event.detail.data.revision: number
    }
});
```

## Что получает send

После расширения из первого примера вызов полностью типизирован через [`@vkma.dev/bridge`](/bridge/):

```ts
const response = await bridge.send("MyAppBackendCall", {
    path: "/counter",
    body: { id: 1 },
});
// response: { status: number; payload: unknown }

try {
    await bridge.send("MyAppBackendCall", { path: "/boom" });
} catch (failed) {
    // failed содержит данные MyAppBackendCallFailed.
}
```

Используйте имена ответных событий с окончаниями `Result` и `Failed`, как в примере.

## Правила

- Расширяйте `@vkma.dev/bridge-schema`, а не `@vkma.dev/bridge`.
- Добавлять новые записи можно, менять или удалять встроенные нельзя. Исправления типов событий VK выходят в новых версиях пакета.

Если JSON-документ каталога нужен во время выполнения, см. [каталог как данные](/bridge-schema/data/).

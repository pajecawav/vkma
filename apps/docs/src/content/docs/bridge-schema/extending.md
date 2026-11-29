---
title: "Расширение каталога VK Bridge через declare module"
description: "Расширение трёх карт через declare module: свои методы, события без запроса и правила слияния."
sidebar:
    order: 1
    label: "Расширение каталога"
---

Каталог событий — интерфейсы в корне `@vkma.dev/bridge-schema`, расширяй их через `declare module` без своей версии пакета.

## Куда положить объявление

Создайте глобальный файл объявлений `.d.ts` внутри `include` вашего `tsconfig`, например `src/bridge-catalogue.d.ts`:

```ts
// src/bridge-catalogue.d.ts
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

Ключ `ReceiveDataMap` зависит от характера события. Для метода с ответом это имя метода, как у встроенного `VKWebAppGetUserInfo: UserInfo`: именно по нему `send` выводит тип ответа. Для события без запросной стороны это само имя события.

Пример выше — метод с ответом: мини-приложение живёт в нестандартном хосте (собственная обёртка, dev-заглушка) и вызывает свой `MyAppBackendCall`, хост отвечает `MyAppBackendCallResult` / `MyAppBackendCallFailed`.

## Событие без запроса

Хост сообщает сам, без `send`. Добавьте одну запись в `ReceiveDataMap`:

```ts
declare module "@vkma.dev/bridge-schema" {
    interface ReceiveDataMap {
        MyAppSyncUpdate: { revision: number };
    }
}
```

Теперь оно сужается в `subscribe`:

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
    // тело MyAppBackendCallFailed — отклонение как у любого Failed
}
```

Имена — обычные строковые литералы, каталог не валидирует схему именования. Держите соглашение `…Result` / `…Failed` для ответных событий: на него опирается соответствие в `ReceiveEventMap`.

## Правила

- Цель расширения — корень `@vkma.dev/bridge-schema`. Слияние объявлений работает только для модуля, объявляющего интерфейсы; `@vkma.dev/bridge` лишь реэкспортирует карты. `declare module "@vkma.dev/bridge"` не объединится.
- Только расширение. Слияние интерфейсов в TypeScript не меняет и не удаляет существующие члены. Правка встроенного каталога (VK поменял полезную нагрузку) выходит в новой версии схемы, а не как расширение.

Если JSON-документ каталога нужен во время выполнения, см. [каталог как данные](/bridge-schema/data/).

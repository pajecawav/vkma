---
title: "Каталог VK Bridge как данные: точки входа /schema и /catalogue"
description: "Точки входа /schema и /catalogue: JSON-документ, таблицы соответствия и заготовки параметров."
sidebar:
    order: 2
    label: "Каталог как данные"
---

Используйте каталог для проверки данных VK Bridge или создания формы выбора метода. `/schema` содержит JSON Schema, `/catalogue` позволяет получить имена методов и заготовки параметров без загрузки схем.

## Точки входа

| Точка входа  | Экспортирует                | Для чего                                                 |
| ------------ | --------------------------- | -------------------------------------------------------- |
| `/schema`    | `eventsSchema`, `catalogue` | Полный JSON Schema документ с `$defs`                    |
| `/catalogue` | `catalogue`, `stubs`        | Соответствие и заготовки параметров без тяжёлого `$defs` |

```ts
import { catalogue, eventsSchema } from "@vkma.dev/bridge-schema/schema";

catalogue.props.VKWebAppInit; // имя определения "VKWebAppInitProps" в $defs
catalogue.events.VKWebAppGetAuthToken; // { result: "VKWebAppAccessTokenReceived", failed: "VKWebAppAccessTokenFailed" }
eventsSchema.$defs.UserInfo; // JSON Schema узел полезной нагрузки
```

## Форма документа

`eventsSchema` использует JSON Schema draft 2020-12:

- `$defs` содержит схемы параметров, ответов и событий.
- `x-vkma-catalogue` содержит таблицы `props`, `receive` и `events` для поиска схем и имён ответных событий.

Записи таблиц ссылаются на `$defs` по имени.

```ts
import type { EventsCatalogue, EventsSchemaDocument } from "@vkma.dev/bridge-schema/schema";

const wiring: EventsCatalogue["events"] = catalogue.events;
const doc: EventsSchemaDocument = eventsSchema;
```

## Валидация

Для проверки ответа установите валидатор с поддержкой draft 2020-12, например Ajv. Сохраните весь `$defs`, чтобы работали ссылки между определениями:

```ts
import { eventsSchema } from "@vkma.dev/bridge-schema/schema";
import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020();
const validateUserInfo = ajv.compile({
    $defs: eventsSchema.$defs,
    $ref: "#/$defs/UserInfo",
});

if (validateUserInfo(data)) {
    // data соответствует каталогу для VKWebAppGetUserInfo
}
```

## Заготовки параметров

`stubs` содержит заготовки обязательных параметров:

```ts
import { stubs } from "@vkma.dev/bridge-schema/catalogue";

stubs.VKWebAppStorageGet; // { keys: [] }
stubs.VKWebAppShowWallPostBox; // { attachments: "" }
```

Подставляйте заготовку в форму после выбора метода. Перед отправкой заполните её реальными значениями. Заготовка может быть неполной, а при нескольких вариантах схемы использует первый.

[Расширение через `declare module`](/bridge-schema/extending/) меняет только типы, но не JSON Schema и заготовки.

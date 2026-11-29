---
title: "Каталог VK Bridge как данные: точки входа /schema и /catalogue"
description: "Точки входа /schema и /catalogue: JSON-документ, таблицы соответствия и заготовки параметров."
sidebar:
    order: 2
    label: "Каталог как данные"
---

Помимо типов, пакет экспортирует каталог как данные, доступные во время выполнения: JSON Schema документ и таблицы соответствия. Панель devtools, [инспектор](/devtools/inspector/) и валидаторы читают именно их.

## Точки входа

| Точка входа  | Экспортирует                | Для чего                                                 |
| ------------ | --------------------------- | -------------------------------------------------------- |
| `/schema`    | `eventsSchema`, `catalogue` | Полный JSON Schema документ с `$defs`                    |
| `/catalogue` | `catalogue`, `stubs`        | Соответствие и заготовки параметров без тяжёлого `$defs` |

```ts
import { catalogue, eventsSchema } from "@vkma.dev/bridge-schema/schema";

catalogue.props.VKWebAppInit; // "VKWebAppInitProps" — имя определения в $defs
catalogue.events.VKWebAppGetAuthToken; // { result: "VKWebAppAccessTokenReceived", failed: "VKWebAppAccessTokenFailed" }
eventsSchema.$defs.UserInfo; // JSON Schema узел полезной нагрузки
```

## Форма документа

`eventsSchema` — JSON Schema draft 2020-12:

- `$defs` — определения полезных нагрузок (обычные объекты, перечисления `enum`, ветки `anyOf`);
- `x-vkma-catalogue` — три таблицы соответствия: `props` (отправляемые методы), `receive` (принимаемые имена), `events` (методы с соответствием `Result`/`Failed`).

Записи таблиц ссылаются на `$defs` по имени.

```ts
import type { EventsCatalogue, EventsSchemaDocument } from "@vkma.dev/bridge-schema/schema";

const wiring: EventsCatalogue["events"] = catalogue.events;
const doc: EventsSchemaDocument = eventsSchema;
```

## Валидация

`$defs` — обычный JSON Schema документ. Если данные приходят извне (запись из логов, чужой скрипт сбора), проверяйте их своим валидатором:

```ts
import { eventsSchema } from "@vkma.dev/bridge-schema/schema";
import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020();
const validateUserInfo = ajv.compile(eventsSchema.$defs.UserInfo);

if (validateUserInfo(data)) {
    // data соответствует каталогу для VKWebAppGetUserInfo
}
```

## Заготовки параметров

`stubs` из `/catalogue` сопоставляет методу минимальный объект из обязательных параметров. В заготовку попадает только обязательное: при `anyOf` берётся первая ветка, то, что нельзя вывести, в заготовке отсутствует:

```ts
import { stubs } from "@vkma.dev/bridge-schema/catalogue";

stubs.VKWebAppStorageGet; // { keys: [] }
stubs.VKWebAppShowWallPostBox; // { attachments: "" }
```

Применение: панель с формой «выберите метод, получите заготовку параметров». Так панель devtools заполняет форму Execute, а инспектор свои поля; весь `$defs` при этом загружать не нужно.
Расширение через `declare module` на данные не влияет: [оно](/bridge-schema/extending/) меняет только типы.

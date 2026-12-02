---
title: "Типы VK API: именование, EnumNames, MethodMap"
description: "Типы из корня пакета: объекты, параметры, ответы, константы EnumNames и API_VERSION."
sidebar:
    order: 1
    label: "Типы"
---

Импортируйте типы параметров и ответов из `@vkma.dev/api-schema`. Устанавливать Zod или Valibot для этого не нужно.

```ts
import type { AppsGetCatalogParams } from "@vkma.dev/api-schema";

const params: AppsGetCatalogParams = { count: 10 };
```

## Именование

Имя типа содержит раздел VK API и название объекта или метода:

| Что               | Пример                                                       |
| ----------------- | ------------------------------------------------------------ |
| Объекты           | `apps_apps` → `AppsApp`                                      |
| Параметры метода  | `apps.getCatalog` → `AppsGetCatalogParams`                   |
| Ответ             | `apps.getCatalog` → `AppsGetCatalogResponse`                 |
| Расширенный ответ | `apps.getFriendsList` → `AppsGetFriendsListExtendedResponse` |

Тип ответа описывает данные внутри поля `response`, без обёртки `{ response: T }`. Имена свойств сохраняются в формате VK API, например `first_name` и `last_name`.

## EnumNames

Для перечислений с именованными значениями доступны константы с суффиксом `EnumNames`. Используйте их вместо числовых значений:

```ts
import { AdsAdApprovedEnumNames } from "@vkma.dev/api-schema";

// { NOT_MODERATED: 0, PENDING_MODERATION: 1, APPROVED: 2, REJECTED: 3 } as const
AdsAdApprovedEnumNames.APPROVED; // 2
```

## API_VERSION

```ts
import { API_VERSION } from "@vkma.dev/api-schema"; // "5.199"
```

Константа `API_VERSION` содержит версию VK API, из которой собран пакет. Как эта версия связана с версией пакета, см. в [версиях](/api-schema/versioning/).

## MethodMap

`MethodMap` позволяет найти типы по имени метода, например `MethodMap["apps.getCatalog"]["params"]`.

Поле `params` есть у каждого метода. Поле `response` есть только для методов с описанным в схеме ответом. При нескольких вариантах ответа оно содержит объединение типов. Учитывайте отсутствие `response`, если пишете общий API-клиент:

```ts
import type { MethodMap } from "@vkma.dev/api-schema";

type Response<M extends keyof MethodMap> = MethodMap[M] extends { response: infer R } ? R : void;

type Call = <M extends keyof MethodMap>(
    method: M,
    params: MethodMap[M]["params"],
) => Promise<Response<M>>;
```

Типы не проверяют фактический ответ сервера. Для проверки данных используйте [`MethodSchemas`](/api-schema/validators/).

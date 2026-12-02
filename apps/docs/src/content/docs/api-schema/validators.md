---
title: "Zod и valibot схемы VK API: MethodSchemas"
description: "zod и valibot: суффикс Schema, MethodSchemas и гранулярные импорты ради быстрого запуска."
sidebar:
    order: 2
    label: "Валидаторы"
---

Схемы проверяют параметры запросов и ответы VK API во время выполнения. Выберите валидатор, который используете в проекте. Имена схем в `/zod` и `/valibot` совпадают и заканчиваются на `Schema`.

```sh
npm install @vkma.dev/api-schema zod
# или: pnpm add / yarn add / bun add
```

Для Valibot замените `zod` на `valibot` в команде установки. Поддерживаются Zod 4 и Valibot 1. Если нужны только типы из корня пакета, валидатор устанавливать не нужно.

## Zod

```ts
import { AppsGetCatalogParamsSchema } from "@vkma.dev/api-schema/zod";

AppsGetCatalogParamsSchema.parse({ count: 10 });
```

`parse` выбрасывает исключение при неверных данных. Чтобы обработать ошибку без `try/catch`, используйте `safeParse`:

```ts
import { MessagesSendParamsSchema } from "@vkma.dev/api-schema/zod";

const result = MessagesSendParamsSchema.safeParse(input);

if (!result.success) {
    console.error(result.error.issues);
}
```

Здесь `input` содержит данные, которые нужно проверить.

## Valibot

У схем Valibot нет методов `.parse()` и `.safeParse()`. Передавайте схему первым аргументом функции из `valibot`:

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot";
import { parse, safeParse } from "valibot";

const object = parse(BaseObjectSchema, { id: 1, title: "app" });
const result = safeParse(BaseObjectSchema, input);

if (!result.success) {
    console.error(result.issues);
}
```

## MethodSchemas

Если имя метода известно во время выполнения, найдите его схемы в `MethodSchemas`:

```ts
import { MethodSchemas } from "@vkma.dev/api-schema/zod";

const schema = MethodSchemas["apps.getCatalog"];
schema.params.parse({ count: 10 });
schema.response.parse(await callVkApi("apps.getCatalog", { count: 10 }));
```

В примере `callVkApi` обозначает ваш API-клиент. Он должен вернуть сам ответ, без обёртки `{ response: … }`.

Поле `params` есть у каждого метода, а `response` только у методов с описанным в каталоге ответом. `response` проверяет базовый вариант ответа. Для расширенного варианта импортируйте соответствующую схему отдельно.

В `/valibot` доступна такая же карта. Проверка параметров выглядит так:

```ts
import { MethodSchemas } from "@vkma.dev/api-schema/valibot";
import { parse } from "valibot";

parse(MethodSchemas["apps.getCatalog"].params, { count: 10 });
```

## Гранулярные импорты

Если среда не удаляет неиспользуемые экспорты, импорт из `/zod` или `/valibot` загружает весь набор схем. Чтобы не загружать его в CLI или серверной функции, импортируйте нужный раздел напрямую:

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot/base/objects";
import { MessagesSendParamsSchema } from "@vkma.dev/api-schema/zod/messages/methods";
```

Путь состоит из валидатора, раздела VK API и файла. Например, `/zod/messages/methods` содержит схемы параметров методов `messages`. Доступные файлы: `methods`, `objects`, `responses`. Расширение файла в импорте не нужно.

## zod или valibot

Имена, структура и гранулярные пути совпадают. Выбирайте по валидатору, который уже в проекте, и импортируйте из его точки входа. Версию API, под которую собраны схемы, смотрите в [версиях](/api-schema/versioning/).

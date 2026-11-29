---
title: "Zod и valibot схемы VK API: MethodSchemas"
description: "zod и valibot: суффикс Schema, MethodSchemas и гранулярные импорты ради быстрого запуска."
sidebar:
    order: 2
    label: "Валидаторы"
---

Схемы живут в двух точках входа: `@vkma.dev/api-schema/zod` и `@vkma.dev/api-schema/valibot`. Имена в обоих одинаковые, с суффиксом `Schema`.

```sh
npm install @vkma.dev/api-schema zod      # или valibot — что используете
# или: pnpm add / yarn add / bun add
```

Обе зависимости необязательны и нужны ровно тогда, когда вы импортируете соответствующую точку входа: zod ^4, valibot ^1. Потребители только типов из корня не тянут ни тот, ни другой.

## Схемы

```ts
import { AppsGetCatalogParamsSchema } from "@vkma.dev/api-schema/zod";

AppsGetCatalogParamsSchema.parse({ count: 10 });
```

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot";

BaseObjectSchema.parse({ id: 1, title: "app" });
```

Для доверенных границ (ответы API, чужой ввод) удобнее `safeParse`, он не бросает исключений и возвращает дерево ошибок:

```ts
const result = MessagesSendParamsSchema.safeParse(input);

if (!result.success) {
    // result.error — issues с путями до невалидных полей
}
```

## MethodSchemas

`MethodSchemas` — версия `MethodMap` для проверки во время выполнения: те же ключи, поля `params` и `response`. Прямой кандидат на проверку входа и выхода API-клиента:

```ts
import { MethodSchemas } from "@vkma.dev/api-schema/zod";

const schema = MethodSchemas["apps.getCatalog"];
schema.params.parse({ count: 10 });
schema.response.parse(await callVkApi("apps.getCatalog", { count: 10 }));
```

Правила те же, что у [MethodMap](/api-schema/types/): `params` есть у каждого метода, `response` — только у задокументировавших ответ. В поле `response` во время выполнения лежит базовый вариант (`<method>_response`); расширенные варианты ответа (`…_extended_response` и прочие) — отдельные именованные экспорты. Поля объявлены как `z.ZodType<…>` / `v.GenericSchema<…>`. Вызовы `parse`/`safeParse` доступны в обеих точках входа одинаково.

## Гранулярные импорты

Сводные файлы `/zod` и `/valibot` реэкспортируют всё, и в обычном Node без tree-shaking один импорт из сводного файла вычисляет весь пакет, тысячи схем. Когда важно время запуска (serverless, CLI), импортируйте секционный модуль напрямую:

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot/base/objects";
import { MessagesSendParamsSchema } from "@vkma.dev/api-schema/zod/messages/methods";
```

Спецификаторы без расширений. Секция — домен VK API, их около шестидесяти: `account`, `ads`, `apps`, `base`, `messages`, `users`, `wall`, `widgets`, …; файл — `methods`, `objects` или `responses`.

## zod или valibot

Имена, структура и гранулярные пути совпадают. Выбирайте по валидатору, который уже в проекте, и импортируйте из его точки входа. Версию API, под которую собраны схемы, смотрите в [версиях](/api-schema/versioning/).

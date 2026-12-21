---
title: "Типы и схемы VK API"
description: Типы и zod/valibot-схемы всего VK API, сгенерированные из официальной схемы.
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/api-schema` содержит типы TypeScript и схемы [Zod](https://zod.dev) и [Valibot](https://valibot.dev) для [VK API](https://dev.vk.com/). Пакет генерируется из официальной схемы [VKCOM/vk-api-schema](https://github.com/VKCOM/vk-api-schema).

```sh
npm install @vkma.dev/api-schema
# или: pnpm add / yarn add / bun add
# необязательные зависимости, только если используете соответствующую точку входа
npm install zod      # для @vkma.dev/api-schema/zod
npm install valibot  # для @vkma.dev/api-schema/valibot
```

## Использование

Для типов импортируйте из корня пакета. Zod и Valibot не нужны:

```ts
import { API_VERSION, type AppsGetCatalogParams } from "@vkma.dev/api-schema";

const params: AppsGetCatalogParams = { count: 10 };
```

Для проверки данных через Zod используйте `/zod`:

```ts
import { AppsGetCatalogParamsSchema } from "@vkma.dev/api-schema/zod";

AppsGetCatalogParamsSchema.parse({ count: 10 });
```

Для проверки через Valibot используйте `/valibot` и функцию `parse`:

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot";
import { parse } from "valibot";

parse(BaseObjectSchema, { id: 1, title: "app" });
```

## Как выбрать импорт

| Задача                           | Импорт                         |
| -------------------------------- | ------------------------------ |
| Типизировать параметры и ответы  | `@vkma.dev/api-schema`         |
| Проверить данные через Zod 4     | `@vkma.dev/api-schema/zod`     |
| Проверить данные через Valibot 1 | `@vkma.dev/api-schema/valibot` |

Пакет не отправляет запросы к VK API. Используйте типы и схемы со своим API-клиентом. Версия `0.5199.x` описывает VK API `5.199`. Передавайте `API_VERSION` в параметр `v`, чтобы версия запросов совпадала с типами.

## Дальше

- [Типы параметров и ответов](/api-schema/types/)
- [Проверка данных через Zod и Valibot](/api-schema/validators/)
- [Выбор версии VK API](/api-schema/versioning/)
- [Скилл для типизации и проверки ответов VK API](/mcp/#vkma-api-schema)

## Ссылки

- [npm: @vkma.dev/api-schema](https://www.npmjs.com/package/@vkma.dev/api-schema)

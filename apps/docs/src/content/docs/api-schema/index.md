---
title: "@vkma.dev/api-schema — типы и схемы VK API"
description: Типы и zod/valibot-схемы всего VK API, сгенерированные из официальной схемы.
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/api-schema` — сгенерированные типы TypeScript и схемы [zod](https://zod.dev) / [valibot](https://valibot.dev) для [VK API](https://dev.vk.com/), собранные из [VKCOM/vk-api-schema](https://github.com/VKCOM/vk-api-schema).

```sh
npm install @vkma.dev/api-schema
# или: pnpm add / yarn add / bun add
# необязательные зависимости, только если используете соответствующую точку входа
npm install zod      # для @vkma.dev/api-schema/zod
npm install valibot  # для @vkma.dev/api-schema/valibot
```

## Использование

Типы и константы — из корня (валидаторы не нужны):

```ts
import { API_VERSION, AppsApp, AppsGetCatalogParams, MessagesMessage } from "@vkma.dev/api-schema";

const params: AppsGetCatalogParams = { count: 10 };
```

zod-схемы из `@vkma.dev/api-schema/zod` (имена несут суффикс `Schema`):

```ts
import { AppsGetCatalogParamsSchema } from "@vkma.dev/api-schema/zod";

AppsGetCatalogParamsSchema.parse({ count: 10 });
```

valibot-схемы из `@vkma.dev/api-schema/valibot` (те же имена):

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot";

BaseObjectSchema.parse({ id: 1, title: "app" });
```

## Как устроен пакет

Схемы zod и valibot, гранулярные импорты и `MethodSchemas` описаны в разделе [Валидаторы](/api-schema/validators/). Что такое `MethodMap` и как читаются имена типов, рассказано в разделе [Типы](/api-schema/types/). Минорная версия пакета кодирует версию VK API (`0.5199.x` ↔ API `5.199`), об этом раздел [Версии](/api-schema/versioning/).

## Дальше

- [Типы](/api-schema/types/) — именование, EnumNames, API_VERSION, MethodMap
- [Валидаторы](/api-schema/validators/) — zod и valibot, гранулярные импорты
- [Версии](/api-schema/versioning/) — минор как версия VK API, обновление схемы

## Ссылки

- [npm: @vkma.dev/api-schema](https://www.npmjs.com/package/@vkma.dev/api-schema)

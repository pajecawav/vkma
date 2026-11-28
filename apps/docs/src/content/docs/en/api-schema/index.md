---
title: "@vkma.dev/api-schema — VK API types and schemas"
description: Types and zod/valibot schemas for the whole VK API, generated from the official schema.
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/api-schema` is generated TypeScript types plus [zod](https://zod.dev) and [valibot](https://valibot.dev) schemas for the [VK API](https://dev.vk.com/), built from [VKCOM/vk-api-schema](https://github.com/VKCOM/vk-api-schema).

```sh
npm install @vkma.dev/api-schema
# or: pnpm add / yarn add / bun add
# optional peers, only if you use the corresponding subpath
npm install zod      # for @vkma.dev/api-schema/zod
npm install valibot  # for @vkma.dev/api-schema/valibot
```

## Usage

Types and constants from the root (no validator dependency needed):

```ts
import { API_VERSION, AppsApp, AppsGetCatalogParams, MessagesMessage } from "@vkma.dev/api-schema";

const params: AppsGetCatalogParams = { count: 10 };
```

zod schemas from `@vkma.dev/api-schema/zod` (export names carry a `Schema` suffix):

```ts
import { AppsGetCatalogParamsSchema } from "@vkma.dev/api-schema/zod";

AppsGetCatalogParamsSchema.parse({ count: 10 });
```

valibot schemas from `@vkma.dev/api-schema/valibot` (same names):

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot";

BaseObjectSchema.parse({ id: 1, title: "app" });
```

## How the package is organized

The zod and valibot schemas, granular imports and `MethodSchemas` are covered in [Validators](/en/api-schema/validators/). What `MethodMap` is and how type names are read is in [Types](/en/api-schema/types/). The package minor encodes the VK API version (`0.5199.x` ↔ API `5.199`), see [Versioning](/en/api-schema/versioning/).

## Next

- [Types](/en/api-schema/types/) — naming, EnumNames, API_VERSION, MethodMap
- [Validators](/en/api-schema/validators/) — zod and valibot, granular imports
- [Versioning](/en/api-schema/versioning/) — the minor as the VK API version, schema updates

## Links

- [npm: @vkma.dev/api-schema](https://www.npmjs.com/package/@vkma.dev/api-schema)

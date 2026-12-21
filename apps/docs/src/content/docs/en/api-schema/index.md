---
title: "VK API types and schemas"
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

Import types from the package root. Zod and Valibot are not required:

```ts
import { API_VERSION, type AppsGetCatalogParams } from "@vkma.dev/api-schema";

const params: AppsGetCatalogParams = { count: 10 };
```

To validate data with Zod, use `/zod`:

```ts
import { AppsGetCatalogParamsSchema } from "@vkma.dev/api-schema/zod";

AppsGetCatalogParamsSchema.parse({ count: 10 });
```

To validate with Valibot, use `/valibot` and the `parse` function:

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot";
import { parse } from "valibot";

parse(BaseObjectSchema, { id: 1, title: "app" });
```

## Choosing an import

| Task                                  | Import                         |
| ------------------------------------- | ------------------------------ |
| Type request parameters and responses | `@vkma.dev/api-schema`         |
| Validate data with Zod 4              | `@vkma.dev/api-schema/zod`     |
| Validate data with Valibot 1          | `@vkma.dev/api-schema/valibot` |

The package does not send VK API requests. Use its types and schemas with your own API client. Version `0.5199.x` describes VK API `5.199`. Pass `API_VERSION` as the `v` parameter so your requests match the types.

## Next

- [Parameter and response types](/en/api-schema/types/)
- [Validating data with Zod and Valibot](/en/api-schema/validators/)
- [Choosing a VK API version](/en/api-schema/versioning/)
- [Agent skill for VK API types and validation](/en/mcp/#vkma-api-schema)

## Links

- [npm: @vkma.dev/api-schema](https://www.npmjs.com/package/@vkma.dev/api-schema)

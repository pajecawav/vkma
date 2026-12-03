---
title: "Zod and valibot VK API schemas: MethodSchemas"
description: "zod and valibot schemas: the Schema suffix, MethodSchemas and granular imports for cold start."
sidebar:
    order: 2
    label: "Validators"
---

Schemas validate VK API request parameters and responses at runtime. Choose the validator you use in your project. Schema names in `/zod` and `/valibot` match and end in `Schema`.

```sh
npm install @vkma.dev/api-schema zod
# or: pnpm add / yarn add / bun add
```

For Valibot, replace `zod` with `valibot` in the install command. Zod 4 and Valibot 1 are supported. If you only need types from the package root, you do not need a validator.

## Zod

```ts
import { AppsGetCatalogParamsSchema } from "@vkma.dev/api-schema/zod";

AppsGetCatalogParamsSchema.parse({ count: 10 });
```

`parse` throws an exception for invalid data. Use `safeParse` to handle validation errors without `try/catch`:

```ts
import { MessagesSendParamsSchema } from "@vkma.dev/api-schema/zod";

const result = MessagesSendParamsSchema.safeParse(input);

if (!result.success) {
    console.error(result.error.issues);
}
```

Here, `input` contains the data to validate.

## Valibot

Valibot schemas do not have `.parse()` or `.safeParse()` methods. Pass the schema as the first argument to a function from `valibot`:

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

If the method name is known at runtime, look up its schemas in `MethodSchemas`:

```ts
import { MethodSchemas } from "@vkma.dev/api-schema/zod";

const schema = MethodSchemas["apps.getCatalog"];
schema.params.parse({ count: 10 });
schema.response.parse(await callVkApi("apps.getCatalog", { count: 10 }));
```

In this example, `callVkApi` represents your API client. It must return the response data without the `{ response: … }` wrapper.

Every method has `params`. Only methods with a response described in the catalogue have `response`. The `response` schema validates the base response variant. Import a separate schema to validate an extended variant.

The same map is available in `/valibot`. Validate parameters like this:

```ts
import { MethodSchemas } from "@vkma.dev/api-schema/valibot";
import { parse } from "valibot";

parse(MethodSchemas["apps.getCatalog"].params, { count: 10 });
```

## Granular imports

If your environment does not remove unused exports, an import from `/zod` or `/valibot` loads the full schema set. Import a section directly to avoid loading all schemas in a CLI or server function:

```ts
import { BaseObjectSchema } from "@vkma.dev/api-schema/valibot/base/objects";
import { MessagesSendParamsSchema } from "@vkma.dev/api-schema/zod/messages/methods";
```

The path contains the validator, VK API section and file. For example, `/zod/messages/methods` contains parameter schemas for `messages` methods. Available files are `methods`, `objects` and `responses`. Do not add a file extension to the import.

## zod or valibot

Names, structure and granular paths are identical. Pick by the validator already in your project and import from its subpath. The API version the schemas were built for is in [versioning](/en/api-schema/versioning/).

---
name: vkma-api-schema
description: Type VK API methods by dotted name with @vkma.dev/api-schema, validate parameters or responses with Zod or Valibot, or diagnose version, envelope and extended-response mismatches.
---

# Type and validate a VK API call

Find the dotted method name, the API version sent by the client and a sample
of the data it returns. Compare the version with `API_VERSION` from
`@vkma.dev/api-schema`. This package supplies types and schemas; keep the
project's transport and authentication. For `VKWebApp*` event payloads
use the Bridge catalogue instead.

## Look up types by method

Use the root entry for types only. No validator is required. For example:

```ts
import type { MethodMap } from "@vkma.dev/api-schema";

type Catalog = MethodMap["apps.getCatalog"];
export const params = { count: 10 } satisfies Catalog["params"];
export type CatalogPage = Catalog["response"];
```

Preserve VK's snake_case fields. `response` describes the success value
inside `{ response: … }`. Check whether the client already unwraps it.
If the transport returns an error envelope, handle that before validation.

For generic code, check whether `MethodMap[M]` has a `response` property.
An absent entry means the installed schema doesn't describe that response.
Check the VK method page and the installed declarations before adding a
local type. Keep unknown data `unknown` until validated.

## Validate external data

Use the project's existing validator. For one known method import its
section directly to avoid loading all schemas. Choose one example:

```ts
import { AppsGetCatalogResponseSchema } from "@vkma.dev/api-schema/zod/apps/responses";

export function checkCatalog(value: unknown) {
    return AppsGetCatalogResponseSchema.safeParse(value);
}
```

```ts
import { AppsGetCatalogResponseSchema } from "@vkma.dev/api-schema/valibot/apps/responses";
import { safeParse } from "valibot";

export function checkCatalog(value: unknown) {
    return safeParse(AppsGetCatalogResponseSchema, value);
}
```

On success use `result.data` (Zod 4) or `result.output` (Valibot 1).
On failure inspect `result.error.issues` or `result.issues`, respectively.
For parameters, look in `apps/methods` for `AppsGetCatalogParamsSchema`.

For a runtime choice of methods, use `MethodSchemas` from `/zod` or
`/valibot`. Each entry has `params`; check for `response` before parsing.
The map uses the base response even where `MethodMap` includes a union.
For an extended call, look up the matching named schema in `responses`.

## Verify

Typecheck the consumer. For the catalog example, `{ count: 0, items: [] }`
should pass, while `{ count: 0, items: "bad" }` and the wrapped
`{ response: { count: 0, items: [] } }` should fail. For the app's own
method, exercise a real success fixture and the separate API error path.

## References

- [VK API reference](https://dev.vk.ru/ru/reference) and [apps.getCatalog](https://dev.vk.ru/ru/method/apps.getCatalog) — check method parameters, permissions and documented results.
- [VK's source schema](https://github.com/VKCOM/vk-api-schema) and [package versioning](https://vkma.dev/en/api-schema/versioning.md) — compare versions when a field is missing.
- [Type lookup](https://vkma.dev/en/api-schema/types.md) and [validator imports](https://vkma.dev/en/api-schema/validators.md) — find generated names and section paths.

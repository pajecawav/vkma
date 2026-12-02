---
title: "VK API types: naming, EnumNames, MethodMap"
description: "Types from the package root: objects, params, responses, EnumNames constants and API_VERSION."
sidebar:
    order: 1
    label: "Types"
---

Import parameter and response types from `@vkma.dev/api-schema`. You do not need to install Zod or Valibot.

```ts
import type { AppsGetCatalogParams } from "@vkma.dev/api-schema";

const params: AppsGetCatalogParams = { count: 10 };
```

## Naming

Type names contain the VK API section and object or method name:

| What              | Example                                                      |
| ----------------- | ------------------------------------------------------------ |
| Objects           | `apps_apps` → `AppsApp`                                      |
| Method params     | `apps.getCatalog` → `AppsGetCatalogParams`                   |
| Response          | `apps.getCatalog` → `AppsGetCatalogResponse`                 |
| Extended response | `apps.getFriendsList` → `AppsGetFriendsListExtendedResponse` |

Response types describe the data inside the `response` field, without the `{ response: T }` wrapper. Property names keep the VK API format, such as `first_name` and `last_name`.

## EnumNames

Enums with named values have constants ending in `EnumNames`. Use them instead of numeric values:

```ts
import { AdsAdApprovedEnumNames } from "@vkma.dev/api-schema";

// { NOT_MODERATED: 0, PENDING_MODERATION: 1, APPROVED: 2, REJECTED: 3 } as const
AdsAdApprovedEnumNames.APPROVED; // 2
```

## API_VERSION

```ts
import { API_VERSION } from "@vkma.dev/api-schema"; // "5.199"
```

The constant carries the VK API version the package was generated from. How this version relates to the package version is in [versioning](/en/api-schema/versioning/).

## MethodMap

Use `MethodMap` to find types by method name, for example `MethodMap["apps.getCatalog"]["params"]`.

Every method has `params`. Only methods with a response described in the schema have `response`. Multiple response variants form a union. Account for missing `response` when writing a generic API client:

```ts
import type { MethodMap } from "@vkma.dev/api-schema";

type Response<M extends keyof MethodMap> = MethodMap[M] extends { response: infer R } ? R : void;

type Call = <M extends keyof MethodMap>(
    method: M,
    params: MethodMap[M]["params"],
) => Promise<Response<M>>;
```

Types do not validate the actual server response. Use [`MethodSchemas`](/en/api-schema/validators/) to validate data.

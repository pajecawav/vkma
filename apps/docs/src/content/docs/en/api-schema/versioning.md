---
title: "Choosing a VK API version"
description: "The package minor encodes the VK API version: 0.5199.x is built from API 5.199."
sidebar:
    order: 3
    label: "Versioning"
---

The `@vkma.dev/api-schema` version identifies the VK API version described by its types and validators. For example, `0.5199.x` corresponds to API `5.199`.

## Reading the version

| Package version | VK API version |
| --------------- | -------------- |
| `0.5199.x`      | `5.199`        |
| `0.5200.x`      | `5.200`        |

Run `npm view @vkma.dev/api-schema versions --json` to see published releases. The table illustrates versioning, not release availability.

## API_VERSION

Pass the `API_VERSION` constant as the `v` parameter in your requests:

```ts
import { API_VERSION } from "@vkma.dev/api-schema"; // "5.199"

const url = `https://api.vk.com/method/apps.get?v=${API_VERSION}&…`;
```

When an app hardcodes `v` and it drifts from `API_VERSION`, the package's types describe a different API version than the server actually answers with.

## Updating the package

Both `^0.5199.0` and `~0.5199.0` allow versions `>=0.5199.0 <0.5200.0`. Updating within that range does not switch the app to another VK API version.

To move to another API version, select the corresponding package version explicitly. For example, once types for API `5.200` are published:

```sh
npm install @vkma.dev/api-schema@^0.5200.0
```

After updating, check type errors and test your API client. Patches within one minor correct types and validators for the same API version. A corrected type can expose an error in app code.

See [Types](/en/api-schema/types/) and [Validators](/en/api-schema/validators/) for usage.

---
title: "@vkma.dev/bridge-schema"
description: "A catalogue of every VK Bridge event as data: JSON Schema and TypeScript types."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/bridge-schema` contains types for VK Bridge parameters, responses and events, plus a JSON Schema catalogue. Use it for your own tools or to work with types without the bridge.

If you use [`@vkma.dev/bridge`](/en/bridge/), these types are already available from it. No separate installation is needed.

```sh
npm install @vkma.dev/bridge-schema
# or: pnpm add / yarn add / bun add
```

## Types

The root entrypoint exports the payload types plus the three catalogue maps:

- `RequestPropsMap`: request props of every sendable method
- `ReceiveDataMap`: data of every receivable event
- `ReceiveEventMap`: wiring of a method to its `Result`/`Failed` event names

```ts
import type { RequestPropsMap, UserInfo } from "@vkma.dev/bridge-schema";

type InitProps = RequestPropsMap["VKWebAppInit"];
```

## Extending the catalogue

For a custom host, add method types with `declare module`. This does not add a method to VK. Your host must implement it.

```ts
// src/bridge-catalogue.d.ts
import "@vkma.dev/bridge-schema";

declare module "@vkma.dev/bridge-schema" {
    interface RequestPropsMap {
        VKWebAppMyCustomMethod: { foo: string };
    }
    interface ReceiveDataMap {
        VKWebAppMyCustomMethod: { bar: number };
    }
    interface ReceiveEventMap {
        VKWebAppMyCustomMethod: {
            result: "VKWebAppMyCustomMethodResult";
            failed: "VKWebAppMyCustomMethodFailed";
        };
    }
}
```

After this, `send("VKWebAppMyCustomMethod", { foo: "x" })` is fully typed through [`@vkma.dev/bridge`](/en/bridge/) (which resolves response types via these maps).

Use the method name in `ReceiveDataMap`, not its `Result` event name. Put the file in a directory included by `tsconfig.json`. See [Extending the catalogue](/en/bridge-schema/extending/) for a full example and limitations.

## The catalogue as data

`@vkma.dev/bridge-schema/schema` exports the raw document for runtime consumers: devtools panels, inspectors, validators.

## Next

- [Adding custom methods and events](/en/bridge-schema/extending/)
- [JSON Schema and parameter templates](/en/bridge-schema/data/)

## Links

- [npm: @vkma.dev/bridge-schema](https://www.npmjs.com/package/@vkma.dev/bridge-schema)

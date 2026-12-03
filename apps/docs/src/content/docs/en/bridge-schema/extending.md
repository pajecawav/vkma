---
title: "Extending the VK Bridge catalogue with declare module"
description: "Augmenting the three maps via declare module: your own methods, push events and the merging rules."
sidebar:
    order: 1
    label: "Extending the catalogue"
---

If you develop a custom host, add types for its methods and events with `declare module`. These declarations change types only. Your host must handle the requests and send responses.

## Where the declaration lives

Create a `.d.ts` file covered by `include` in your `tsconfig.json`. The import at the top tells TypeScript to extend the existing module instead of declaring a new one:

```ts
// src/bridge-catalogue.d.ts
import "@vkma.dev/bridge-schema";

declare module "@vkma.dev/bridge-schema" {
    interface RequestPropsMap {
        MyAppBackendCall: {
            path: string;
            body?: Record<string, unknown>;
        };
    }
    interface ReceiveDataMap {
        MyAppBackendCall: { status: number; payload: unknown };
    }
    interface ReceiveEventMap {
        MyAppBackendCall: {
            result: "MyAppBackendCallResult";
            failed: "MyAppBackendCallFailed";
        };
    }
}
```

## What each map does

| Map               | Key                       | What it gives you                                           |
| ----------------- | ------------------------- | ----------------------------------------------------------- |
| `RequestPropsMap` | Method name               | Types the props and makes the name sendable via `send`      |
| `ReceiveDataMap`  | Method name or event name | Types the `send` response and the event data in `subscribe` |
| `ReceiveEventMap` | Method name               | Wiring: the method's `Result` and `Failed` event names      |

For a request's response, use the method name in `ReceiveDataMap`, such as `VKWebAppGetUserInfo`. For an event without a request, use the event's own name.

In this example, the app calls `MyAppBackendCall`. Your host must respond with `MyAppBackendCallResult` or `MyAppBackendCallFailed`.

## A push event with no request

The host reports on its own, no `send` involved. Add a single `ReceiveDataMap` entry:

```ts
import "@vkma.dev/bridge-schema";

declare module "@vkma.dev/bridge-schema" {
    interface ReceiveDataMap {
        MyAppSyncUpdate: { revision: number };
    }
}
```

TypeScript now infers the data type from the event name:

```ts
bridge.subscribe(event => {
    if (event.detail.type === "MyAppSyncUpdate") {
        // event.detail.data.revision: number
    }
});
```

## What send gets

With the first example's augmentation the call is fully typed through [`@vkma.dev/bridge`](/en/bridge/):

```ts
const response = await bridge.send("MyAppBackendCall", {
    path: "/counter",
    body: { id: 1 },
});
// response: { status: number; payload: unknown }

try {
    await bridge.send("MyAppBackendCall", { path: "/boom" });
} catch (failed) {
    // failed contains the MyAppBackendCallFailed data.
}
```

Use response event names ending in `Result` and `Failed`, as in the example.

## Rules

- Extend `@vkma.dev/bridge-schema`, not `@vkma.dev/bridge`.
- You can add entries but cannot change or remove built-in ones. Corrections to VK event types ship in new package versions.

The catalogue's raw JSON document, when you need it at runtime, is covered in [the catalogue as data](/en/bridge-schema/data/).

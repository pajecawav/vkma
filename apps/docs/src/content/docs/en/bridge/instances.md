---
title: "createVKBridge: bridge instances"
description: "The default instance and createVKBridge for isolated instances."
sidebar:
    order: 3
    label: "Instances"
---

The package's default export is one instance per page. Everything else is `createVKBridge`.

## The default instance

```ts
import bridge, { bridgeTap, onEvent, onSend } from "@vkma.dev/bridge";
```

The default instance is visible to [devtools](/en/devtools/) with no setup. For most mini apps this is all you need.

## createVKBridge

```ts
import { createVKBridge } from "@vkma.dev/bridge";

const bridge = createVKBridge("1.0.0");
```

The first argument is a version string: the web transport puts it into the envelope as `connectVersion`, so the host sees which bridge it is talking to. The only option is `tap: BridgeTap`: a foreign tap, when the event stream should be shared.

Each instance keeps its own subscribers and its own request/response pairs: two instances never mix up each other's responses, even on the same page.

## When you need your own instance

- Tests: `createVKBridge` works against a stub `window.parent`, no page needed.
- Isolation: the instance's traffic stays out of the shared tap and of [devtools](/en/devtools/) until you pass `tap: bridgeTap` from the root module to share the stream.

A fresh instance gets its own tap with a 500-event buffer; the size is not configurable on the instance, but you can build your own via `createTap(limit)` and pass it in the options.

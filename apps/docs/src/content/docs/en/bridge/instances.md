---
title: "createVKBridge: bridge instances"
description: "The default instance and createVKBridge for isolated instances."
sidebar:
    order: 3
    label: "Instances"
---

Use the default instance for a typical mini app. Create a separate one with `createVKBridge` when you need independent subscriptions or a separate event log.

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

The first argument sets the bridge version that the instance reports to the web host.

Each instance keeps its own subscribers and its own request/response pairs: two instances never mix up each other's responses, even on the same page.

### When you need your own instance

- In tests, so each test gets an instance with its own subscriptions and requests.
- In a separate module whose traffic should stay out of the shared log.

### Connecting to devtools

By default, devtools does not show traffic from a new instance. Pass the shared log to show it in the panel:

```ts
import { bridgeTap, createVKBridge } from "@vkma.dev/bridge";

const bridge = createVKBridge("1.0.0", { tap: bridgeTap });
```

For a separate log with a different limit, pass `tap: createTap(limit)`. See [Event log](/en/bridge/tap/) for an example.

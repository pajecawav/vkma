---
title: "The bridge event log"
description: "Log requests and host events with onSend and onEvent, read recent entries or create a separate log."
sidebar:
    order: 4
    label: "Event log"
---

Use `onSend` and `onEvent` to log requests, responses and host events. The bridge also stores the last 500 entries, which you can read after attaching a listener.

## onSend and onEvent

```ts
import bridge from "@vkma.dev/bridge";

const offSend = bridge.onSend(event => {
    // every outgoing call
    console.log(event.name, event.payload);
});

const offEvents = bridge.onEvent(event => {
    // everything incoming: responses (kind: "response") and events (kind: "event")
    console.log(event.kind, event.name, event.ok);
});
```

Both return an unsubscribe function. For the default instance the same subscriptions are available as module-level `onSend` / `onEvent` exports from the package root.

## Log entries

Each entry is a `BridgeTapEvent`:

| Field       | Meaning                                                               |
| ----------- | --------------------------------------------------------------------- |
| `id`        | Monotonic counter since page load; pairs a `response` with its `send` |
| `ts`        | `Date.now()` at emit time                                             |
| `direction` | `"out"` for outgoing calls, `"in"` for incoming host data             |
| `kind`      | `"send"` (out), `"response"` (in, paired), `"event"` (in, unpaired)   |
| `name`      | Method or event name                                                  |
| `payload`   | The payload                                                           |
| `reqId`     | On `response`: the `id` of the originating `send`                     |
| `ok`        | On `response`: whether the promise resolved or rejected               |

A response carrying `error_type` is a `response` with `ok: false`, not a separate kind.

Do not modify `payload` in your listeners. Other subscribers have access to the same data.

## Recent events

`onSend`, `onEvent` and `tap.subscribe` receive only new events. Call `drain()` to read recent entries:

```ts
const recent = bridge.tap.drain(); // oldest entries first
```

`drain()` returns a copy of the log without clearing it. When the log reaches its limit, it removes the oldest entries.

The default instance is visible to [devtools](/en/devtools/) with no setup: the panel connects to the log on its own.

## createTap

Create a separate log with a different limit and pass it to an instance. A limit of `0` disables storage:

```ts
import { bridgeTap, createTap, createVKBridge } from "@vkma.dev/bridge";

const ownTap = createTap(100);
const bridge = createVKBridge("1.0.0", { tap: ownTap });
// or feed a new instance's traffic into the shared tap:
const visible = createVKBridge("1.0.0", { tap: bridgeTap });
```

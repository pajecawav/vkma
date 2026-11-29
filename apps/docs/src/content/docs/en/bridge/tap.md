---
title: "The bridge event log: onSend, onEvent and the replay buffer"
description: "onSend and onEvent, the 500-event replay buffer and your own log via createTap."
sidebar:
    order: 4
    label: "Event log"
---

Every bridge instance writes everything passing through it into a tap, an always-on stream of outgoing `send` calls, paired responses and host events.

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
| `direction` | `"out"` — the app called send; `"in"` — the host sent something       |
| `kind`      | `"send"` (out), `"response"` (in, paired), `"event"` (in, unpaired)   |
| `name`      | Method or event name                                                  |
| `payload`   | The payload                                                           |
| `reqId`     | On `response`: the `id` of the originating `send`                     |
| `ok`        | On `response`: whether the promise resolved or rejected               |

A response carrying `error_type` is a `response` with `ok: false`, not a separate kind.

Payloads are never mutated after emit. A listener always sees a snapshot taken at event time.

## The replay buffer

The log keeps a ring of the most recent events (500 by default, dropping the head when full). A subscription — `onSend`, `onEvent` or `tap.subscribe` — brings only what happens after it: past events are never pushed to subscribers.

```ts
const recent = bridge.tap.drain(); // a copy of the ring as it is now, oldest first
```

The ring is for observers: the [devtools panel](/en/devtools/) and the browser extension subscribe, then read `drain()`, so each of them sees the whole history of the page load, whichever attached first. `drain()` clears nothing.

The default instance is visible to [devtools](/en/devtools/) with no setup: the panel connects to the log on its own.

## createTap

The tap is a standalone fan-out hub with no dependency on the bridge. Build your own with a different limit (`0` keeps nothing) and hand it to an instance:

```ts
import { bridgeTap, createTap, createVKBridge } from "@vkma.dev/bridge";

const ownTap = createTap(100);
const bridge = createVKBridge("1.0.0", { tap: ownTap });
// or feed a new instance's traffic into the shared tap:
const visible = createVKBridge("1.0.0", { tap: bridgeTap });
```

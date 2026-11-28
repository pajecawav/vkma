---
title: "@vkma.dev/bridge — an independent VK Bridge"
description: "An independent VK Bridge: the classic API, per-send timeouts and a built-in tap."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/bridge` is an independent VK Bridge for VK Mini Apps. The classic API (`send` / `subscribe` / `supportsAsync` / …) plus a built-in observability tap, per-send timeout/abort and a configurable `request_id` policy.

Types come from [`@vkma.dev/bridge-schema`](/en/bridge-schema/), the catalogue of every platform event as data, with an open interface for your own events.

```sh
npm install @vkma.dev/bridge
# or: pnpm add / yarn add / bun add
```

## Use

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");

// every classic subscribe returns its own unsubscribe function
const off = bridge.subscribe(event => {
    // event.detail.type / event.detail.data, every event from the host
});
```

Or build isolated instances (own tap, own pairing state):

```ts
import { createVKBridge } from "@vkma.dev/bridge";

const bridge = createVKBridge("1.0.0", {
    // the version string is reported to the web host
    requestId: { generator: sequence => `req-${sequence}` },
});
```

## Beyond the classic API

Everything lives on the instance, no extra imports:

```ts
// Every outgoing send / incoming event, always on, replayed to late subscribers
const off = bridge.onSend(event => log(event.name, event.payload));
const off2 = bridge.onEvent(event => log(event.name, event.ok));

// Per-send controls
await bridge.send("VKWebAppGetUserInfo", undefined, { timeout: 5000 });
await bridge.send("VKWebAppShowWallPostBox", props, { signal: controller.signal });

// request_id policy (default: auto-inject __vkma_<n>, that's what pairing uses)
createVKBridge("1.0.0", { requestId: { inject: false } });
```

Importing the package is enough for [devtools](/en/devtools/) to see the bridge traffic: no setup is needed; details on the [event log](/en/bridge/tap/) page.

## Types and custom events

All payload types and the three catalogue maps are re-exported here. To teach the bridge your own (or your proxy backend's) events, extend the catalogue with `declare module`: `send`, `subscribe` and every consumer of the types pick it up. How to do it, and which rules apply, is described in [Extending the catalogue](/en/bridge-schema/extending/).

## Transports

The bridge runs on the web (an iframe inside the host), in Android WebView, iOS WebView and React Native; the transport is picked automatically. Details on the [Method support and environment](/en/bridge/transports/) page.

## Next

- [Events and subscriptions](/en/bridge/events/) — response pairing, errors, subscribe
- [Timeouts and cancellation](/en/bridge/send-options/) — timeout, AbortSignal, retries
- [Instances and request_id](/en/bridge/instances/) — createVKBridge and isolation
- [Event log](/en/bridge/tap/) — onSend/onEvent and the replay buffer
- [Method support and environment](/en/bridge/transports/) — supportsAsync, isWebView, isIframe

## Links

- [npm: @vkma.dev/bridge](https://www.npmjs.com/package/@vkma.dev/bridge)

---
title: "VK Bridge for VK Mini Apps"
description: "Connect an independent VK Bridge: initialize with VKWebAppInit, fetch user info, subscribe to events, and debug requests."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/bridge` is an independent alternative to [the official `@vkontakte/vk-bridge`](https://github.com/VKCOM/vk-bridge). Use it to call VK Bridge methods and receive host events with the familiar `send`, `subscribe` and `supportsAsync` methods.

Install it in your mini app project:

```sh
npm install @vkma.dev/bridge
# or: pnpm add / yarn add / bun add
```

## Use

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");

const off = bridge.subscribe(event => {
    if (event.detail.type === "VKWebAppUpdateConfig") {
        console.log(event.detail.data.appearance);
    }
});

// Call this when you no longer need the subscription.
off();
```

`send` returns a promise with the host's response. TypeScript checks the method name and parameters and infers the response type.

## Timeouts and cancellation

Without a timeout, `send` waits indefinitely. Use the third argument to limit the wait or cancel it through an `AbortSignal`:

```ts
const controller = new AbortController();

const user = await bridge.send("VKWebAppGetUserInfo", undefined, {
    timeout: 5000,
    signal: controller.signal,
});
```

See [Timeouts and cancellation](/en/bridge/send-options/) for error handling and cancellation behavior.

## Debugging

The connected [devtools panel](/en/devtools/) automatically shows requests and responses from the default instance. For custom logging, use `onSend` and `onEvent`:

```ts
const offSend = bridge.onSend(event => console.log(event.name, event.payload));
const offEvent = bridge.onEvent(event => console.log(event.kind, event.payload));
```

Both return an unsubscribe function.

## Types and custom events

Parameter and response types are available from `@vkma.dev/bridge`. You do not need to install [`@vkma.dev/bridge-schema`](/en/bridge-schema/) separately to use the bridge.

If you have a custom host with its own events, follow [Extending the catalogue](/en/bridge-schema/extending/) to add their types.

## Transports

The bridge works in iframes, Android WebView, iOS WebView and React Native. No transport configuration is needed. Before calling a method that is not available in every client, check it with [`supportsAsync`](/en/bridge/transports/).

## Next

- [Bridge skills for Codex and OpenCode](/en/mcp/#vkma-bridge)
- [Events, subscriptions and error handling](/en/bridge/events/)
- [Timeouts and cancellation](/en/bridge/send-options/)
- [Creating separate instances](/en/bridge/instances/)
- [Event log](/en/bridge/tap/)
- [Checking method support and environment](/en/bridge/transports/)
- [Open your first mini app inside VK](/en/create-vk-mini-app/)

## Links

- [npm: @vkma.dev/bridge](https://www.npmjs.com/package/@vkma.dev/bridge)

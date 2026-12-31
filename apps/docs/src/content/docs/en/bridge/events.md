---
title: "VK Bridge events: send, subscribe, response pairing"
description: "How send gets its response and errors, and how to subscribe to host events."
sidebar:
    order: 1
    label: "Events and subscriptions"
---

Use `send` to call a host method and wait for its response. Use `subscribe` to react to incoming events, such as a theme change.

## send

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");
// user has type UserInfo.
```

TypeScript checks parameters and infers the response type. If the catalogue does not describe response data for a method, its return type is `Promise<void>`.

### The response

On success, `send` returns the response data without the event wrapper. Handle host errors with `try/catch`.

### Errors

The host returns an object with `error_type` and `error_data`, not an `Error` instance:

```ts
try {
    await bridge.send("VKWebAppGetUserInfo");
} catch (failed) {
    if (typeof failed === "object" && failed !== null && "error_type" in failed) {
        console.error("Host error", failed);
    } else {
        console.error("Request failed", failed);
    }
}
```

Without a response, `send` keeps waiting. Add a [`timeout` or `signal`](/en/bridge/send-options/) to limit the wait. Timeout and cancellation errors are `Error` instances.

## subscribe

The handler receives the event name in `event.detail.type` and its data in `event.detail.data`:

```ts
const off = bridge.subscribe(event => {
    switch (event.detail.type) {
        case "VKWebAppUpdateConfig":
            // event.detail.data.appearance: "light" | "dark"
            break;
        case "VKWebAppLocationChanged":
            // event.detail.data.location: string
            break;
    }
});

off(); // unsubscribe
```

Call the returned function when removing a component or when you no longer need the subscription. `bridge.unsubscribe(listener)` is also available.

## Which one to use

| Task                                           | Method      |
| ---------------------------------------------- | ----------- |
| Fetch user data or read storage                | `send`      |
| Open the post composer and wait for its result | `send`      |
| React to theme, location or inset changes      | `subscribe` |

Responses to `send` also land in `subscribe`. If you write a global handler, filter them out by event type: `…Result` and `…Failed`.

Use the [event log](/en/bridge/tap/) to debug requests and responses.

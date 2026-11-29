---
title: "VK Bridge events: send, subscribe, response pairing"
description: "How send gets its response and errors, and how to subscribe to host events."
sidebar:
    order: 1
    label: "Events and subscriptions"
---

`send` is request-response: you call a method, the host answers with a `Result` or `Failed` event. `subscribe` is the incoming stream: everything the host sends, including answers to `send` calls.

## send

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");
// user: UserInfo — id, first_name, photo_100, …
```

Types come from the [`@vkma.dev/bridge-schema`](/en/bridge-schema/) catalogue: props from `RequestPropsMap`, the response from `ReceiveDataMap`. A method with no receive side in the catalogue (e.g. `VKWebAppLibverifyCheck`) resolves as `Promise<void>`.

## The response

The `send` promise resolves with the `Result` event body and rejects with the `Failed` event body. An answer nobody is waiting for stays an ordinary event: it reaches `subscribe` and leaves the promises alone.

## Errors

The rejection is not an `Error`. It is the `Failed` event body. Discriminate by `error_type`:

```ts
import type { ErrorData } from "@vkma.dev/bridge";

try {
    await bridge.send("VKWebAppGetUserInfo");
} catch (failed) {
    const data = failed as ErrorData;
    switch (data.error_type) {
        case "client_error": // data.error_data.error_reason
            break;
        case "api_error": // data.error_data.error_msg, error_code
            break;
        case "auth_error": // data.error_data.error_reason
            break;
    }
}
```

If no answer ever arrives, the promise hangs forever. Add a [`timeout` or `signal`](/en/bridge/send-options/).

## subscribe

Every incoming event, responses to `send` included. The shape is `event.detail.type` / `event.detail.data`, delivered as-is:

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

`subscribe` returns its own unsubscribe function; the classic `bridge.unsubscribe(listener)` exists too. A handler may unsubscribe mid-dispatch.

## Which one to use

- You need an answer — `send`: `VKWebAppGetUserInfo`, `VKWebAppStorageGet`, `VKWebAppShowWallPostBox` (the promise resolves when the user closes the box).
- The host reports on its own — `subscribe`: `VKWebAppUpdateConfig`, `VKWebAppLocationChanged`, `VKWebAppAudioPaused`, `VKWebAppUpdateInsets`.

Responses to `send` also land in `subscribe`. If you write a global handler, filter them out by event type: `…Result` and `…Failed`.

What happens to every event along the way is visible in the [event log](/en/bridge/tap/). It records sends, responses and events alike.

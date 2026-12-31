---
title: "VK Bridge send options: timeout and AbortSignal"
description: "The third argument of send: timeout, AbortSignal and what happens to a late response."
sidebar:
    order: 2
    label: "Timeouts and cancellation"
---

The third argument of `send` bounds how long the call waits. Without it, a send the host never answers never settles.

```ts
import bridge from "@vkma.dev/bridge";

const controller = new AbortController();

await bridge.send("VKWebAppGetUserInfo", undefined, {
    timeout: 5000,
    signal: controller.signal,
});
```

## Options

| Option    | Type          | Effect                                         |
| --------- | ------------- | ---------------------------------------------- |
| `timeout` | `number`      | Reject after N milliseconds without a response |
| `signal`  | `AbortSignal` | Reject the moment `abort()` fires              |

The two are independent. Pass either or both.

### timeout

When the wait expires, `send` rejects with an `Error` whose `name` is `"TimeoutError"`:

```ts
try {
    await bridge.send("VKWebAppGetUserInfo", undefined, { timeout: 5000 });
} catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
        // the host did not answer within 5 seconds
    }
}
```

### signal

Call `abort()` when you no longer need the response, such as when leaving a screen:

```ts
const controller = new AbortController();
const request = bridge.send("VKWebAppGetUserInfo", undefined, { signal: controller.signal });
controller.abort();

try {
    await request;
} catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
        console.log("Wait cancelled");
    }
}
```

Cancellation rejects `send` with an `Error` whose `name` is `"AbortError"`. If the signal is already aborted, the bridge does not send the request.

## The late response

Timeouts and cancellation stop waiting. They do not cancel an action the host is already performing. A late response cannot change the promise's result. It reaches `subscribe` and the [event log](/en/bridge/tap/) as an event with `kind: "event"`.

## Retries

The bridge does not retry automatically. Another `send` calls the host method again.

Do not retry payments, publications or other side effects just because a request timed out. The host may have performed the first action even if no response arrived. Check the action's result first.

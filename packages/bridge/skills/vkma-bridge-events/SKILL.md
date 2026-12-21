---
name: vkma-bridge-events
description: Handle VK host lifecycle and config events, fix duplicate listeners, trace missing or late responses with the @vkma.dev/bridge tap, or type custom host methods and push events.
---

# Handle and observe VK Bridge events

Choose the surface by the consumer. Use the `send` promise for the
result of one call, `subscribe` for host-driven app state and the tap
for diagnostics. `subscribe` sees paired replies too: handling the same
purchase or reward there and in the promise can apply it twice.

## Subscribe for the lifetime of the owner

```ts
import bridge from "@vkma.dev/bridge";

export function watchVisibility(setHostHidden: (hidden: boolean) => void) {
    return bridge.subscribe(({ detail }) => {
        if (detail.type === "VKWebAppViewHide") setHostHidden(true);
        if (detail.type === "VKWebAppViewRestore") setHostHidden(false);
    });
}
```

Call the returned function on teardown; in React return it from the effect.
For a game, pause idempotently on either host hide or document hide.
Listen for `visibilitychange` in browsers: VK's hide and restore events
are for its Android and iOS apps.
Only accept input once both are visible. In the clicker starter the next
tap resumes the remaining time **and scores**. Restore alone doesn't start
the timer. For `VKWebAppUpdateConfig`, check whether `@vkma.dev/vkui-bridge`
already manages the setting before adding a second listener.

## Trace a missing result

`onSend` and `onEvent` on the default bridge are live only. When attaching
after startup, subscribe and take the snapshot synchronously, with no
`await` between them. `drain()` copies the last 500 entries oldest first;
it does not clear them. For a short diagnostic, collect metadata only:

```ts
import { bridgeTap } from "@vkma.dev/bridge";

export function traceBridge() {
    const rows: string[] = [];
    const record = (event: ReturnType<typeof bridgeTap.drain>[number]) => {
        const { id, kind, name, reqId, ok } = event;
        rows.push(JSON.stringify({ id, kind, name, reqId, ok }));
    };
    const stop = bridgeTap.subscribe(record);
    bridgeTap.drain().forEach(record);
    return { rows, stop };
}
```

Stop after reproduction. Leave shared event objects untouched. Match a
`response.reqId` to a `send.id` on the same tap. The wire `request_id`
is a different identifier. The promise strips it; classic subscriptions
receive raw data. A late reply after local cancellation or timeout can
appear as an unpaired `event`. Check the caller's rejection too.

If `createVKBridge` is involved, check which instance sent the call. A
new instance has a private tap unless passed `{ tap: bridgeTap }`. Each
instance has its own request counter: use a distinct `requestId.generator`
prefix per instance sharing a host, or reuse the singleton.

## Type a custom host

For an actual host extension, add a `.d.ts` included in the app's
TypeScript project. Make `@vkma.dev/bridge-schema` directly resolvable at
the same version the bridge uses. Extend its root, not the bridge re-export:

```ts
// src/host.d.ts
import "@vkma.dev/bridge-schema";

declare module "@vkma.dev/bridge-schema" {
    interface RequestPropsMap {
        MyAppSync: { revision: number };
    }
    interface ReceiveDataMap {
        MyAppSync: { saved: boolean };
        MyAppChanged: { revision: number };
    }
    interface ReceiveEventMap {
        MyAppSync: { result: "MyAppSyncResult"; failed: "MyAppSyncFailed" };
    }
}
```

Key the response data by **method**, not by result event. A push such
as `MyAppChanged` needs only `ReceiveDataMap`. Declarations add types,
not runtime support or overrides for VK methods. Verify type inference
at the send and narrowed subscription, and have the host echo the
request ID in both success and failure replies.

Mount, dispose and remount a listener, then trigger one event. Expect one
update. For tracing, attach after a send and before its reply: expect one
send and one paired response, including when a second observer attaches.

## References

- [VK Bridge event index](https://dev.vk.ru/ru/bridge/overview) — open the method page for the exact result and failure names. Don't derive them by appending `Result` or `Failed`; compare the installed `ReceiveEventMap`.
- [VKWebAppViewHide](https://dev.vk.ru/ru/bridge/VKWebAppViewHide), [VKWebAppViewRestore](https://dev.vk.ru/ru/bridge/VKWebAppViewRestore) and [background mode](https://dev.vk.ru/ru/development/frontend/background-mode) — check platform support and suspended delivery.
- [VKWebAppGetConfig](https://dev.vk.ru/ru/bridge/VKWebAppGetConfig) and [VKWebAppUpdateConfig](https://dev.vk.ru/ru/bridge/VKWebAppUpdateConfig) — compare the initial snapshot with later updates.
- For package-specific behavior, see the [tap log](https://vkma.dev/en/bridge/tap.md) and [catalogue augmentation](https://vkma.dev/en/bridge-schema/extending.md).

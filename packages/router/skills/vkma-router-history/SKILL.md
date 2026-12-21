---
name: vkma-router-history
description: Configure or debug @vkma.dev/router deep links, hash modes, VK Bridge location sync, cold-start history, Back destinations, navigation blockers, VKUI swipe-back and native exit gestures.
---

# History, host sync and Back

Record the starting URL, the action and the expected Back destination. Reproduce
once in a fresh tab and once by navigating inside the app. A reload may retain
history state, including masked routes, so it isn't a fresh link.

## Preserve public URLs

- `#/post/7` → `createVkHistory()` (default `hash`).
- `#?path=%2Fpost%2F7` → `createVkHistory({ mode: "hash-param" })`. Preserve
  unrelated hash parameters and any custom `pathParam` name.
- `/post/7` → for a standalone site, omit `history` in `createRouter` and
  verify the server returns the app at nested paths.

Both hash modes read the other format but write their own. Keep VK launch
parameters in the real query string. Router search belongs inside the route,
for example `?vk_app_id=123#/post/7?tab=comments`.

## Connect the host once

Create `vkHistory` in the app module and pass `history: vkHistory.history` to
`createRouter`. Export both `router` and `vkHistory`. In the entry point, reuse
the existing bridge and initialization. This example works for both hash modes:

```ts
import bridge from "@vkma.dev/bridge";
import { createBridgeSync, createSwipeBackManager } from "@vkma.dev/router";
import { router, vkHistory } from "./app";

void bridge.send("VKWebAppInit");
export const sync = createBridgeSync({
    history: router.history,
    bridge,
    serializePayload: location =>
        vkHistory.serializePayload(`${location.pathname}${location.search}${location.hash}`),
    parsePayload: vkHistory.parsePayload,
});
export const swipeBack = createSwipeBackManager({ history: router.history, bridge });
```

For default `hash` you can omit both converters. Call `sync.destroy()` and
`swipeBack.destroy()` when disposing the app. Recreating these subscriptions
in render duplicates host messages.

- **Host one screen behind:** inspect `VKWebAppSetLocation` after the initial
  send and each distinct change. Serialize the history event's location;
  `window.location.hash` may still contain the previous entry.
- **Unexpected jump:** `VKWebAppChangeFragment` and `VKWebAppLocationChanged`
  replace the current entry. An echo of the current location is ignored.
  A manual hash edit and a local Back are different actions.

## Trace the stack

1. `nav.back()` pops one entry; `nav.backToFirst()` returns to the first entry,
   which need not be `/`. Check whether the sender used `push` or `replace`.
   `nav.block(callback)` blocks on `true`; back, forward and go arrive as
   `POP`. Remove the blocker with the returned function when it no longer applies.
2. On first entry, `AppRootShell` reconstructs preceding panels in declaration
   order within the target view. A custom root needs `useInflate(app)`. Check
   `createApp({ inflate: false })` and explicit hook overrides. Earlier panels
   missing a required parameter are skipped; reusing `$id` fills it with the
   target's value. Warm navigation keeps the actual stack.
3. A modal can be open behind a panel URL. Inspect the active matches and
   overlay state, not just the address bar. For nested sheets or a restored
   popout, check the dismissal sequence in `vkma-router-overlays`.

## Identify the gesture

- **Swipe between panels:** use `useEnableSwipeBack(false, panelHandle)` from
  `/preset` inside a drag-sensitive panel. Omitting the handle makes the request
  app-wide. Any active `false` wins. A swipe needs a previous distinct panel in
  the same view; overlay entries and changes to the same panel's params are
  skipped. Check that the gesture lands on the previewed panel.
- **Exit the mini app:** the native manager enables exit at index zero and
  disables it deeper. `swipeBack.setOverride(false)` suppresses exit until
  `setOverride(null)` restores automatic control. `enabled: false` always wins.
  Standard apps send `VKWebAppSetSwipeSettings`; `appType: "internal"` uses
  `VKWebAppEnableSwipeBack` / `VKWebAppDisableSwipeBack` instead.

Check the URL and Back destination after a cold launch, a push and a host
jump. Report which gesture checks ran on a VK device and which used fakes.

## References

- [Router history and the host](https://vkma.dev/en/router/history.md) — compare history modes, sync wiring and per-panel gesture settings.
- [VKWebAppSetLocation](https://dev.vk.ru/ru/bridge/VKWebAppSetLocation) — check the outgoing location and `replace_state` against VK's contract.
- [VKWebAppChangeFragment](https://dev.vk.ru/ru/bridge/VKWebAppChangeFragment) and [VKWebAppLocationChanged](https://dev.vk.ru/ru/bridge/VKWebAppLocationChanged) — inspect incoming navigation events.
- [VKWebAppSetSwipeSettings](https://dev.vk.ru/ru/bridge/VKWebAppSetSwipeSettings) — check native swipe support separately from VKUI panel gestures.

---
title: "Router history and the host: hash modes, swipe-back"
description: "hash and hash-param modes, VKWebAppSetLocation sync, and swipe-back management."
sidebar:
    order: 4
    label: "History and the host"
---

Choose an address format, then connect host synchronization and back-gesture management. Create these connections once after creating the router, not on every component render.

## History modes

`createVkHistory` returns an object with a `history` field. Pass that field to `createRouter`:

```ts
import { createVkHistory } from "@vkma.dev/router";

const vkHistory = createVkHistory();
// Pass history: vkHistory.history to createRouter.
```

| Mode                | Example address         | How to enable it                          |
| ------------------- | ----------------------- | ----------------------------------------- |
| `hash`, the default | `#/meeting/7`           | `createVkHistory()`                       |
| `hash-param`        | `#?path=%2Fmeeting%2F7` | `createVkHistory({ mode: "hash-param" })` |
| Browser history     | `/meeting/7`            | Omit `history` in `createRouter`          |

`hash-param` preserves other hash parameters and does not change `location.search`. Rename the `path` parameter with `pathParam`. For browser history, your server must also return the app for nested paths.

Both hash modes read links written in the other hash format, so old links keep working.

## Host sync

For `hash` mode:

```ts
import bridge from "@vkma.dev/bridge";
import { createBridgeSync } from "@vkma.dev/router";
import { router } from "./app";

const sync = createBridgeSync({ history: router.history, bridge });
```

The app reports its current address to the host through `VKWebAppSetLocation` and receives host-initiated changes. A host fragment change replaces the current screen rather than navigating back.

For `hash-param`, save and export `vkHistory` from your router setup file. Pass its conversion functions:

```ts
import bridge from "@vkma.dev/bridge";
import { createBridgeSync } from "@vkma.dev/router";
import { router, vkHistory } from "./app";

const sync = createBridgeSync({
    history: router.history,
    bridge,
    serializePayload: location =>
        vkHistory.serializePayload(`${location.pathname}${location.search}${location.hash}`),
    parsePayload: vkHistory.parsePayload,
});
```

Call `sync.destroy()` to remove subscriptions, such as when removing the app from the page.

## Swipe-back

Connect the native **exit** gesture for the mini app. VKUI handles in-app panel navigation separately:

```ts
import { createSwipeBackManager } from "@vkma.dev/router";

const swipeBack = createSwipeBackManager({
    history: router.history,
    bridge,
    appType: "standard", // default; "internal" is for internal VK apps
});
```

Native exit is enabled on the first history entry and disabled deeper, where VKUI handles panel navigation. Standard apps send only `VKWebAppSetSwipeSettings`; internal apps send only `VKWebAppEnableSwipeBack` / `VKWebAppDisableSwipeBack`.

To always disable native exit, pass `enabled: false` together with `history` and `bridge`. Use `swipeBack.setOverride(false)` for a temporary restriction and `swipeBack.setOverride(null)` to restore automatic control. The `enabled: false` setting takes precedence over overrides. Call `swipeBack.destroy()` when the app is disposed.

### Per-panel gesture setting

```tsx
useEnableSwipeBack(false, panel);
```

Call the hook inside the panel component, such as a drawing or drag-and-drop screen. Pass that panel's reference as the second argument. The setting applies only while the panel is active.

This hook controls VKUI's **in-app panel swipe**, independently of the native manager. Without a panel reference it is app-global. Any active `false` prevents the swipe. `true` permits it only when the current view has a previous panel — it never creates a missing panel or enables native exit.

When upgrading from router 0.2, move native-gesture hook overrides to `swipeBack.setOverride`; keep drawing/drag controls on the hook.

Overlays on top of the history are covered in [modals and popouts](/en/router/modals-and-popouts/).

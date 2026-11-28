---
title: "Router history and the host: hash modes, swipe-back"
description: "hash and hash-param modes, VKWebAppSetLocation sync, and swipe-back management."
sidebar:
    order: 4
    label: "History and the host"
---

A mini app lives in a webview iframe: it has no address bar of its own, and "back" is a system gesture or a host button. The package owns three things: where the URL lives, how the host learns about it, and when the native swipe-back is on.

## History modes

`createVkHistory` from the core layer:

```ts
createVkHistory(); // "hash" (default): #/meeting/7
createVkHistory({ mode: "hash-param" }); // #?path=/meeting/7
// "browser": omit history in createRouter — TanStack takes its default
```

- **`hash`** — the hash is the location. Relevant when the host does not let you own the path.
- **`hash-param`** — the path rides in the `path` hash param (rename it with `pathParam`). Foreign hash params are preserved, `location.search` is untouched.
- **`browser`** — the plain browser history; just do not pass `history` to `createRouter`.

A deep link written in the other hash mode resolves too, so links from old mailings keep working. Blockers and popstate work as in plain TanStack.

## Host sync

`createBridgeSync` wires the history and the host in both directions:

```ts
import { createBridgeSync } from "@vkma.dev/router";

createBridgeSync({ history: router.history, bridge });
```

- Every committed history change goes to the host as `VKWebAppSetLocation` with `replace_state: true`. The share URL and the host's back reflect the app state. The startup location is sent once at creation.
- Incoming `VKWebAppChangeFragment` and `VKWebAppLocationChanged` (host-initiated jumps) become `history.replace(href)`. An echo of your own location is ignored, so no loop arises.
- The host handles "back" via `VKWebAppClose`: `ChangeFragment` does not mean a return to the previous fragment.

Call `createBridgeSync` after the router is created, not next to its declaration at module level: otherwise a module cycle fails with an access-before-initialization error.

## Swipe-back

`createSwipeBackManager` drives the native gesture:

```ts
import { createSwipeBackManager } from "@vkma.dev/router";

createSwipeBackManager({ history: router.history, bridge });
```

The automatic rule: the gesture is enabled while the app can go back in its own history and disabled on the first entry. There the system back must close the app.

The hard opt-out (an app that drives the gesture itself): `createSwipeBackManager({ enabled: false })`. It wins over everything below.

## Per-panel gesture setting

```tsx
useEnableSwipeBack(false, panel);
```

Pass `false` on surfaces where the gesture interferes (drawing pads, drag surfaces), and always pass the panel reference as the second argument. Without it, the setting applies to the wrong panel. The setting lasts while the panel is active and is removed when you leave it. `true` enables the gesture even on the first history entry. The system back then closes the app.

Overlays on top of the history are covered in [modals and popouts](/en/router/modals-and-popouts/).

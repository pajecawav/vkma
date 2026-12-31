---
title: "How to debug VK games and mini apps on a phone"
description: "Connect the remote inspector to an HTML5 game or mini app on Android and iOS. Check VKWebAppInit and other VK Bridge events from your computer."
sidebar:
    order: 6
    label: "Inspector"
---

Open a game or mini app inside VK on your phone and the inspector panel on your computer. Use the panel to inspect VK Bridge requests and responses and call methods on the page. No dev server or browser extension is needed.

![The inspector timeline shows requests from two phones, with the Android response to VKWebAppGetClientVersion expanded.](/screenshots/en/inspector-timeline.webp "Timeline")
![Calling VKWebAppGetClientVersion on an iPhone returned the platform and VK app version.](/screenshots/en/inspector-execute.webp "Execute")
![Android and iOS devices are connected. The Android card shows launch parameters and a Revoke access button.](/screenshots/en/inspector-clients.webp "Clients")

## Connecting a page

1. Open [inspect.vkma.dev](https://inspect.vkma.dev) on your computer. Select **EN** in the setup window to switch from Russian to English. If the window is closed, click **Connect** in the header.
2. Copy the entire generated `<script>` tag. Keep both URL parameters, `id` and `k`.
3. Add the tag first in `<head>`, before the app scripts.
4. Open the game or mini app inside VK. Approve its connection in the panel with **Allow** or **Always allow**.

The tag's URL looks like this. The panel provides the values for `PANEL_ID` and `PUBLIC_KEY`:

```html
<script src="https://inspect.vkma.dev/inspector.js?id=PANEL_ID&k=PUBLIC_KEY"></script>
```

Do not construct a URL with just `id`. Without `k`, the inspector will not send data to the panel. Remove the tag from your app after debugging.

### If a game gets stuck on the loading screen

Connect the inspector before the game engine loads. [Open the game from the VK Games dashboard link](/en/publish-vk-html5-game/) and find `VKWebAppInit` in the timeline. If there's no send, check whether the code waits for all textures and sounds to load before initializing the bridge. If the host already responded successfully, check what condition hides the game's loading screen.

### The console variant

If you can open the page's console, copy the `import()` variant from **Connect** and run it:

```js
import("https://inspect.vkma.dev/inspector.js?id=PANEL_ID&k=PUBLIC_KEY");
```

The page's CSP may block the script. In Android WebView, connecting after the app has loaded can also miss outgoing calls. For full capture, add the tag before the app scripts and reload the page.

## What gets captured

| Where the page is open                        | Outgoing calls                  | Incoming events | Execute |
| --------------------------------------------- | ------------------------------- | --------------- | ------- |
| On `@vkma.dev/bridge`                         | from the bridge's own event log | yes             | yes     |
| Android WebView, script loaded before the app | yes                             | yes             | yes     |
| iOS WebView                                   | yes                             | yes             | yes     |
| Top-level page, web transport                 | yes                             | yes             | yes     |
| Cross-origin iframe on desktop                | no, it needs the extension      | yes             | yes     |

The service event `VKWebAppSettings` never appears in the timeline.

### Call stacks

To see call sites, turn on **Capture call stacks** in **Connect** and copy the updated tag or `import()` for the next page load. This adds `&initiator=1` to the script URL. Expand a request in Timeline to see **Initiator** with the filename, line and column in the loaded JavaScript. Hover over the file to see its path. If the stack contains only dependencies, expand **Dependency stack**. Transport-level stacks may start inside Bridge. Earlier calls cannot be traced retroactively. Capture is off by default.

## Permissions and data

| Action           | Result                                              |
| ---------------- | --------------------------------------------------- |
| **Allow**        | Approve the current connection                      |
| **Always allow** | Remember the page and approve future connections    |
| **Deny**         | Disconnect the page and revoke its saved permission |
| **Rotate**       | Change the panel ID and clear permissions           |

The panel receives full launch parameters, including `sign` and `access_token`. Blurring values in the interface does not remove them from the data. Do not publish the snippet, and connect only pages you trust.

Reloading the tab keeps the same panel ID. A new tab gets a different ID by default. Turn on **Keep the same ID across tabs** to reuse the code after you close and reopen the panel. Copy the new code whenever the ID changes.

## If a page does not connect

Check that the panel tab is open, the snippet was copied in full and the connection is approved.

Data travels directly between browsers through WebRTC. The vkma.dev signaling server helps establish the connection but does not relay bridge traffic. The inspector does not use TURN relays, so some networks with NAT or UDP restrictions cannot connect. Try connecting both devices to the same Wi-Fi network. If the connection is still unavailable, use the [extension](/en/devtools/extension/) on a computer.

## Next

- [Using the panel](/en/devtools/panel/)
- [Debugging with the browser extension](/en/devtools/extension/)
- [Choosing a connection method](/en/devtools/)

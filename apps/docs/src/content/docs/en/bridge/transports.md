---
title: "Method support and environment: supportsAsync, isWebView"
description: "How to check whether the client supports a method (supportsAsync), and where the app runs: isWebView, isIframe, isEmbedded."
sidebar:
    order: 5
    label: "Support and environment"
---

Before calling a method, check whether the current client supports it. Environment checks help distinguish a mini app inside a host from a page opened in a regular browser.

## supportsAsync

`supportsAsync` returns `Promise<boolean>`. Use the result to hide an unavailable action or offer an alternative:

```ts
import bridge from "@vkma.dev/bridge";

if (await bridge.supportsAsync("VKWebAppGetUserInfo")) {
    const user = await bridge.send("VKWebAppGetUserInfo");
    console.log(user);
}
```

On the web, the instance remembers the result for its lifetime. Until the host provides a list of methods, only `VKWebAppInit` is considered supported.

## Environment

All checks are synchronous and return `boolean`:

| Method                  | Returns `true` when                        |
| ----------------------- | ------------------------------------------ |
| `bridge.isWebView()`    | The app runs in iOS or Android WebView     |
| `bridge.isIframe()`     | The page runs in an iframe                 |
| `bridge.isEmbedded()`   | The app runs in a WebView or iframe        |
| `bridge.isStandalone()` | The page runs outside a WebView and iframe |

Environment checks do not replace `supportsAsync`: a method can exist on the platform yet be unavailable in a particular client.

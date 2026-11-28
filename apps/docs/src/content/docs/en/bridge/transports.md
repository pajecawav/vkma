---
title: "Method support and environment: supportsAsync, isWebView"
description: "How to check whether the client supports a method (supportsAsync), and where the app runs: isWebView, isIframe, isEmbedded."
sidebar:
    order: 5
    label: "Support and environment"
---

The bridge runs in four environments: web (an iframe inside the host), Android WebView, iOS WebView and React Native. The transport is picked automatically on every call, in order: Android, iOS, React Native, web.

On the web the bridge talks to the host through `parent.postMessage` with a `"*"` `targetOrigin`, because a mini app cannot know the host origin ahead of time (vk.ru, m.vk.ru, mobile clients).

## supportsAsync

Support detection depends on the environment:

- Android and iOS WebViews check synchronously, by the presence of the method on the native object: an `AndroidBridge[method]` or `messageHandlers[method]` that exists means the method is supported.
- Web: the bridge asks the host once and remembers the answer for the lifetime of the instance. If the host did not answer, only `VKWebAppInit` is considered supported.

```ts
if (await bridge.supportsAsync("VKWebAppShowStoryBox")) {
    await bridge.send("VKWebAppShowStoryBox", props);
}
```

## Environment

A family of synchronous checks on the instance:

- `isWebView()` — iOS or Android WebView;
- `isIframe()` — `window.parent !== window`;
- `isEmbedded()` — WebView or iframe, i.e. the app runs inside a host;
- `isStandalone()` — the opposite: opened outside any host.

Environment checks do not replace `supportsAsync`: a method can exist on the platform yet be unavailable in a particular client.

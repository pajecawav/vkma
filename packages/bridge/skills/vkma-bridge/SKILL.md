---
name: vkma-bridge
description: Integrate @vkma.dev/bridge in a VK Mini App or VK Game, migrate from @vkontakte/vk-bridge, handle launch parameters, or troubleshoot VKWebAppInit, unsupported methods and hanging sends.
---

# Connect an app to VK Bridge

Find the browser entry point, existing `VKWebAppInit` and the call site that
needs a host result. Check which package the app imports in production:
the devtools plugin can replace `@vkontakte/vk-bridge` during development.
For VK Storage use `vkma-bridge-storage`; for subscriptions, custom events
and traffic tracing use `vkma-bridge-events`.

## Start once

1. Use the default export of `@vkma.dev/bridge` across the app. When migrating,
   switch the runtime dependency, imports, types and test mocks together.
   Check for dependencies that still need the old package as a peer. A working
   dev alias alone does not migrate a production build.
2. Send `VKWebAppInit` first, once per page, outside render and repeatable
   component effects. Check module-level calls too: imported modules run
   before the entry point's body. Reuse an existing bootstrap instead of
   sending Init again from each feature.
3. Give host-dependent work a deadline. In a regular browser tab a send
   can wait forever. Keep a usable standalone path. This example starts
   initialization on import in a **browser-only** entry:

```ts
import bridge from "@vkma.dev/bridge";

export const hostReady = bridge.isStandalone()
    ? Promise.resolve(false)
    : bridge.send("VKWebAppInit", undefined, { timeout: 4000 }).then(
          ({ result }) => result,
          () => false,
      );

export async function loadProfile(signal: AbortSignal) {
    if (!(await hostReady)) return null;
    try {
        return await bridge.send("VKWebAppGetUserInfo", undefined, {
            timeout: 2500,
            signal,
        });
    } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") return null;
        throw error;
    }
}
```

Render the fallback for `null`, ignore cancelled work at its owner and
handle other failures there. `isEmbedded()` checks for an iframe or native
WebView; even a non-VK iframe can pass. For display hints, read
`parseURLSearchParamsForGetLaunchParams(location.search)` from the package
root. The result is partial; tolerate missing or invalid values. Keep the
original query intact. Parsing alone cannot authenticate a user.

## Check a method

- Check the installed `RequestProps<"…">` and `ReceiveData<"…">` by method
  name. Check platform support, permissions and user-gesture requirements
  against VK documentation (via VK Dev MCP if available).
- For optional features, check `await bridge.supportsAsync(method)` after
  Init. On web the first check may itself need a `SetSupportedHandlers`
  reply. Don't block initial rendering on it. A supported call can still fail.
- Pass props second, `timeout` in milliseconds and `signal` third. Use
  `undefined` for absent props. A VK failure may be an object with
  `error_type` and `error_data`, not an `Error`.
- A pre-aborted signal prevents dispatch. After dispatch, `AbortError` or
  `TimeoutError` ends the local wait only. Check the actual outcome before
  repeating a write, purchase or permission prompt.

Build the production app. Check a fresh launch inside VK for one Init before
the feature call, then exercise a host rejection and a standalone launch.
Verify that each path leaves loading state and that a cancelled screen
cannot replace a newer result.

## References

Use VK's pages for host behavior. If a page won't load, search the exact
event name with VK Dev MCP (`vk_docs_search`, then `vk_docs_get_page`).
Keep the app's `@vkma.dev/bridge` imports when adapting VK examples.

- [VK Bridge event index](https://dev.vk.ru/ru/bridge/overview) — find a method by task and check its client compatibility, parameters and responses.
- [VKWebAppInit](https://dev.vk.ru/ru/bridge/VKWebAppInit) and [getting started](https://dev.vk.ru/ru/bridge/getting-started) — initialization order, result handling and host error codes.
- [Launch parameters](https://dev.vk.ru/ru/development/launch/launch-params) and [VKWebAppGetLaunchParams](https://dev.vk.ru/ru/bridge/VKWebAppGetLaunchParams) — distinguish URL fields from the host response.
- [VKWebAppGetUserInfo](https://dev.vk.ru/ru/bridge/VKWebAppGetUserInfo) — profile fields for the example above.
- [vkma.dev send options](https://vkma.dev/en/bridge/send-options.md) — local timeout and cancellation behavior specific to this package.

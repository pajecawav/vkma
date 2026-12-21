---
name: vkma-devtools
description: Set up @vkma.dev/devtools in Vite or Rsbuild, troubleshoot a missing /__vkma/ panel, floating button or phone connection, and diagnose missing or duplicate VK Bridge traffic in the timeline.
---

# Inspect a running VK Mini App or VK Game

Find the actual dev command, bundler config and bridge imports, including
dependencies that call VK. The `create-app` starters already install the
plugin. Edit the existing entry rather than registering it twice. For an
agent reading the log via MCP, use `vkma-devtools-mcp`.

## Wire one adapter

Keep the project's current plugins. Install `@vkma.dev/devtools` and
`devframe` as dev dependencies. The app also needs `@vkma.dev/bridge`
available: keep it in runtime dependencies if imported by app code.

**Vite:** add `@devframes/vite` as a dev dependency and merge this into
`vite.config.ts`:

```ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools({ mcp: false })],
};
```

**Rsbuild:** use the dedicated entry in `rsbuild.config.ts`:

```ts
import { vkmaDevtoolsRsbuild } from "@vkma.dev/devtools/rsbuild";

export default {
    plugins: [vkmaDevtoolsRsbuild({ mcp: false })],
};
```

- Keep the default interception if any code uses `@vkontakte/vk-bridge`.
  The plugin redirects those imports during development. A blanket bundler
  alias can also redirect the bridge's own imports and cause a cycle.
- When all callers import `@vkma.dev/bridge` directly, `alias: false` is
  enough. Use its default singleton. A private `createVKBridge` instance
  needs an explicitly shared `bridgeTap` for its sends to appear.
- In an existing Vite DevTools dock setup, keep `hub: true` and open
  the dock. The hub owns the mount and authentication. Rsbuild uses
  the standalone panel.

## Find the first missing step

1. **Panel:** restart the dev server and use its actual origin and plugin
   `base` (default `/__vkma/`, including the trailing slash). A preview of
   a production build does not mount this route. For a deployed page use
   the [extension](https://vkma.dev/en/devtools/extension/) or
   [inspector](https://vkma.dev/en/devtools/inspector/).
2. **App page:** open the app itself on the same server. Check that
   `<base>inject.js` loads as JavaScript, not a fallback HTML page. The
   floating button opens only this client's traffic. Use a separate
   panel tab for Clients and cross-device comparisons.
3. **Client:** complete first-time browser approval with the dev terminal's
   one-time code. A second device needs its own approval. For Vite on LAN,
   bind the server with `--host` and open its LAN address on the phone.
   Check WebSocket connectivity and any `allowedOrigins` list. Rsbuild
   uses a separate socket port advertised by `<base>__connection.json`.
   Refocus a background tab before diagnosing a stale offline badge.
4. **Capture:** select the right client, clear filters and trigger one
   known action. If the bridge is missing, verify a runtime import early
   in the app and check interception. If sends repeat, compare call sites,
   mount effects and repeated subscriptions. A nested response is part
   of the request, not another call.
5. **Reply:** match the send to its nested response and inspect the
   outcome. A plain tab can show sends without a VK host to answer them.
   Check an actual VK launch before concluding a method is broken.
   Execute sends a real call to the selected page; it cannot mock a reply.

Verify one interaction in the standalone panel and the same page's floating
panel. Record the method and outcome before reloading: a reload clears that
client's history. Share field names or sanitized examples only. Copy URL
includes the original launch credentials even when the card blurs them.

## References

- [Vite](https://vkma.dev/en/devtools/vite.md) and [Rsbuild](https://vkma.dev/en/devtools/rsbuild.md) — check adapter options, remote access and socket setup.
- [Panel guide](https://vkma.dev/en/devtools/panel.md) — check timeline filters, client selection and the scope of Execute.
- [VK Bridge event index](https://dev.vk.ru/ru/bridge/overview) — compare the observed request and response with the method's documented payloads and supported platforms.

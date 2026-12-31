---
title: "Connecting devtools to Vite"
description: "vkmaDevtools in vite.config: the /__vkma/ panel, the bridge alias and the FAB in one line."
sidebar:
    order: 1
    label: "Vite plugin"
---

Install the devtools, the [bridge](/en/bridge/) and the devframe Vite adapter:

```sh
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe @devframes/vite
# or: pnpm add -D / yarn add -D / bun add -D
```

Add `vkmaDevtools()` to the plugin list in your existing `vite.config.ts`:

```ts
// vite.config.ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools()],
};
```

Start the dev server and open the panel URL from the terminal, usually `http://localhost:5173/__vkma/`. A floating button is also available on the app page. On the first connection, approve the browser with the code from the terminal.

## What the plugin does

The plugin shows bridge traffic in the [panel](/en/devtools/panel/). If the app uses `@vkontakte/vk-bridge`, it replaces that package with `@vkma.dev/bridge` in the dev build, including imports from dependencies. Production builds are unchanged.

## Options

```ts
vkmaDevtools({
    enabled: true,
    base: "/__vkma/",
    alias: true,
    fabPosition: "bottom-left",
    initiator: true,
    mcp: false,
    allowedOrigins: false,
    hub: false,
});
```

| Option           | Type                                              | Default         | What it does                                                                                    |
| ---------------- | ------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------- |
| `enabled`        | `boolean`                                         | `true`          | `false` disables the panel, collector, Bridge rewrite, MCP route and VKMA dock in Vite DevTools |
| `base`           | `string`                                          | `"/__vkma/"`    | Base for the panel and the [MCP route](/en/devtools/mcp/)                                       |
| `alias`          | `boolean`                                         | `true`          | Alias `@vkontakte/vk-bridge` → `@vkma.dev/bridge` in the dev build                              |
| `initiator`      | `boolean`                                         | `true`          | Capture `bridge.send` call stacks for Timeline                                                  |
| `fabPosition`    | `"bottom-left"` \| `"bottom"` \| `"bottom-right"` | `"bottom-left"` | Initial FAB placement; a placement picked in the panel is remembered per origin and wins        |
| `mcp`            | `boolean` or an `McpRouteOptions` object          | `false`         | [MCP tools](/en/devtools/mcp/) at `<base>__mcp` for AI agents                                   |
| `allowedOrigins` | `false` or a list of origins                      | `false`         | WebSocket `Origin` check; `false` means any origin (the OTP gate stays the trust boundary)      |
| `hub`            | `boolean`                                         | `false`         | Mount the panel as a [Vite DevTools](#vite-devtools-dock) dock instead of a standalone page     |
| `bridge`         | object                                            | —               | Extra connection settings for the panel and the dev server. Rarely needed                       |

The button position selected in the panel is saved for the dev server's origin and overrides `fabPosition`.

To disable the plugin for a single run, configure `vkmaDevtools({ enabled: process.env.VKMA_DEVTOOLS !== "0" })`. Then `VKMA_DEVTOOLS=0 pnpm dev` starts the app without the panel or Bridge interception.

### Call stacks

To find a call site, expand a request in Timeline. Click the underlined filename next to **Initiator** to open it in the editor on the dev server machine. If another package in the workspace sent the request, its name appears next to the file. Without a matching source map you see coordinates in the JavaScript the browser loaded.

Click the arrow next to **Initiator** to expand the stack. Frames from `node_modules` and those marked in the source map’s `ignoreList` are hidden by default. **Show … ignored frames** restores them in their original order. If all frames are hidden, expand **Dependency stack** instead.

The plugin captures a stack on each `bridge.send`. To disable capture, for example while profiling the app, set `vkmaDevtools({ initiator: false })` and reload the app.

### Importing @vkma.dev/bridge directly

If the app imports `@vkma.dev/bridge` itself, the alias is redundant. The panel finds the package's event log on its own. Turn the alias off:

```ts
vkmaDevtools({ alias: false });
```

Keep `alias: true` if you also need to capture requests from dependencies using `@vkontakte/vk-bridge`.

## Phones and tunnels

1. Start Vite with `--host`.
2. Open the app on your phone using your computer's LAN address.
3. Approve the new browser with the one-time code from the terminal.

The phone appears in Clients. Approved browsers are remembered. For a public HTTPS address, use [`@vkma.dev/tunnel`](/en/tunnel/).

By default, `allowedOrigins: false` does not restrict `Origin`, but code approval is still required for a new browser. To restrict page origins as well, set, for example, `allowedOrigins: ["http://192.168.1.5:5173"]`.

## Vite DevTools dock

With [`@vitejs/devtools`](https://devtools.vite.dev/) installed, the panel can be embedded into Vite DevTools instead of a standalone page:

```ts
import { DevTools } from "@vitejs/devtools";
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [DevTools(), vkmaDevtools({ hub: true })],
};
```

With `hub: true`, the panel opens inside Vite DevTools and [MCP](/en/devtools/mcp/) is available at `/__devtools/__mcp`. The plugin's `mcp` option does not apply in this mode.

## Next

- [Using the panel](/en/devtools/panel/)
- [Connecting MCP](/en/devtools/mcp/)

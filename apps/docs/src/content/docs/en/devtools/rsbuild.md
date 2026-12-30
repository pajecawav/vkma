---
title: "vkmaDevtoolsRsbuild: the devtools panel in Rsbuild"
description: "vkmaDevtoolsRsbuild: the same /__vkma/ panel in Rsbuild, no Vite involved."
sidebar:
    order: 2
    label: "Rsbuild adapter"
---

For an Rsbuild project, install the adapter and its dependencies. Vite is not required:

```sh
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe
# or: pnpm add -D / yarn add -D / bun add -D
```

In an existing project with `@rsbuild/core` version 1.0 or later, add the plugin to `rsbuild.config.ts`:

```ts
// rsbuild.config.ts
import { defineConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";
import { vkmaDevtoolsRsbuild } from "@vkma.dev/devtools/rsbuild";

export default defineConfig({
    plugins: [pluginReact(), vkmaDevtoolsRsbuild()],
});
```

Start the dev server and open the panel URL from the terminal. On the first connection, approve the browser with the one-time code.

## Differences from the Vite plugin

The same [panel](/en/devtools/panel/) at `/__vkma/`, floating button, bridge import replacement and [MCP](/en/devtools/mcp/) are available.

The Rsbuild adapter does not support `hub` or `bridge`. When connecting from a phone, note that WebSocket communication uses a separate port. That port must also be reachable from the device.

## Options

```ts
vkmaDevtoolsRsbuild({
    enabled: true,
    base: "/__vkma/",
    alias: true,
    fabPosition: "bottom-left",
    initiator: false,
    mcp: false,
    allowedOrigins: false,
});
```

| Option           | Type                                              | Default         | What it does                                                                                     |
| ---------------- | ------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------ |
| `enabled`        | `boolean`                                         | `true`          | `false` disables the panel, collector, Bridge rewrite, MCP route and separate WebSocket server   |
| `base`           | `string`                                          | `"/__vkma/"`    | Base for the panel, the RPC bridge and the MCP route                                             |
| `alias`          | `boolean`                                         | `true`          | Rewrite `@vkontakte/vk-bridge` imports; `false` when the app imports `@vkma.dev/bridge` directly |
| `fabPosition`    | `"bottom-left"` \| `"bottom"` \| `"bottom-right"` | `"bottom-left"` | Initial FAB placement; a placement picked in the panel is remembered per origin and wins         |
| `initiator`      | `boolean`                                         | `false`         | Show `bridge.send` stacks in Timeline with locations in the bundled JavaScript                   |
| `mcp`            | `boolean` or an `McpRouteOptions` object          | `false`         | MCP tools at `<base>__mcp`                                                                       |
| `allowedOrigins` | `false` or a list of origins                      | `false`         | WebSocket `Origin` check                                                                         |

If your app imports `@vkma.dev/bridge` directly, set `alias: false`. The button position chosen in the panel is saved and overrides `fabPosition`.

## Next

- [Using the panel](/en/devtools/panel/)
- [Connecting MCP](/en/devtools/mcp/)

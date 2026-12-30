# @vkma.dev/devtools

[![npm](https://img.shields.io/npm/v/@vkma.dev/devtools.svg)](https://www.npmjs.com/package/@vkma.dev/devtools)

Devtools for VK Mini Apps: a `/__vkma/` panel on your own Vite dev server
with a live VK Bridge dialogue (outgoing sends, paired responses, incoming
events), a connected-clients registry and an execute bridge.

Docs: https://vkma.dev/devtools

## Setup

```sh
# Vite:
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe @devframes/vite
# Rsbuild (no vite needed):
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe
# or: pnpm add -D / yarn add -D / bun add -D
```

Only the adapter you use is a hard dependency: `vite` and `@devframes/vite`
are optional peers (Vite mode), and `@rsbuild/core` likewise (Rsbuild mode).
A Rsbuild app installs the devtools without pulling Vite, and vice versa.

```ts
// vite.config.ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools()],
};
```

Both adapters are enabled by default. Pass `enabled: false` to `vkmaDevtools`
or `vkmaDevtoolsRsbuild` to skip the panel, collector, bridge rewrite and MCP
route. This also skips the VKMA dock in Vite DevTools.

One line gives the mini app:

- **`/__vkma/`.** The panel (SPA + RPC/WebSocket on Vite's own port, like
  `/__unocss` for UnoCSS).
- **The dev alias.** `@vkontakte/vk-bridge` is aliased to `@vkma.dev/bridge`
  (set `alias: false` to opt out; apps importing `@vkma.dev/bridge` directly
  don't need it), so every importer, dependencies included, runs through
  the devtools tap.
- **The FAB.** A floating button on the app page opening the same panel as
  an overlay. Its initial placement is configurable:
  `vkmaDevtools({ fabPosition: "bottom-left" })` (`bottom-left`, `bottom`
  or `bottom-right`, default `bottom-right`); a placement picked in the
  panel is remembered per origin and wins over the configured initial
  value. The Rsbuild adapter (`@vkma.dev/devtools/rsbuild`) accepts the
  same option.

## What you get

- **Timeline.** A ledger of the bridge traffic: each send opens a request
  group with its paired response nested beneath it (round-trip duration,
  ok/error mark); unsolicited VK events stand alone. Filterable by type
  and name; payloads expand into a collapsible JSON tree with copy.
- **Initiator** (on by default). Expand a request to see where the
  app called `bridge.send`. Vite maps served project modules back to
  source and opens linked locations in the dev server's editor. Rsbuild
  and unmapped frames show browser coordinates. Frame URLs omit origins,
  queries and fragments. Set `initiator: false` in `vkmaDevtools` or
  `vkmaDevtoolsRsbuild` to skip stack capture and its per-send overhead.
- **Execute.** Send any bridge event into a chosen connected client from
  the panel; the round-trip result lands right there.
- **Clients.** Every connected page script (desktop tab, phone on LAN,
  iframe, standalone) with UA, platform, launch params, and a per-card
  copy action for the page's original URL (launch tokens included: the
  masking on the card is visual only).
- **Embedded scope.** The FAB panel shows only its own page's traffic
  (colored client badge in the header); a page reload resets its history.
- **MCP for coding agents.** Off by default; turn on with
  `vkmaDevtools({ mcp: true })` (or a full `McpRouteOptions` with a bearer
  `authorization` token and `allowedOrigins` for tunnel/LAN setups). Five flat
  tools at `/__vkma/__mcp` (Streamable HTTP): `vkma:mcp-list-clients`,
  `vkma:mcp-query-events`, `vkma:mcp-get-request`,
  `vkma:mcp-wait-for-events` (read), and `vkma:mcp-execute` (action).
  `vkma:mcp-state` was removed. Select a client explicitly, search its events,
  inspect a send by global `requestSeq`, then wait from a pinned
  `runId`/`sessionId`/`afterSeq` watermark without polling. Execute calls the
  real bridge once; it is not replay or a mock and must not be automatically retried.
  MCP-only redaction masks credential keys and URL credentials, and every response
  is JSON-safe and ≤64 KiB. Payloads are bounded previews; search uses the same
  redacted previews, not raw data. Free-text secrets cannot be reliably scrubbed.
  The shared ring retains at most 500 events/~8 MiB: cursors expire, reloads reset,
  and missing activity after history loss is never reported as a successful empty wait.
  No recording, persistence or raw bypass. Embedded scope applies to all tools.
  Standalone Vite and Rsbuild routes with `mcp: true` or an options object also
  offer `diagnose-bridge`, `debug-method`, `watch-bridge` and `compare-clients`
  prompts. Read `vkma://bridge/VKWebAppOpenApp` for a method contract or
  `vkma://clients/{clientId}/events` for the latest 30 events without payloads.
  See the [complete API and workflow](https://vkma.dev/en/devtools/mcp/).
  In hub mode the hub owns its own aggregate MCP endpoint.

## Remote (phone on LAN / tunnel)

Run Vite with `--host`. Auth is always on: the first browser connects via
the OTP printed in the dev server terminal (or the one-click link it
prints). The WebSocket origin check is open by default; the OTP gate is
the trust boundary, so pass `allowedOrigins` to lock it down.

## Vite DevTools dock (hub mode)

With [`@vitejs/devtools`](https://devtools.vite.dev/) installed, mount the
panel as one of its docks instead of standalone:

```ts
import { DevTools } from "@vitejs/devtools";
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [DevTools(), vkmaDevtools({ hub: true })],
};
```

The hub then owns the panel mount and the RPC bridge (one WebSocket and one
auth gate shared with every other dock); our plugin keeps the bridge
interception and the FAB/collector injection. The MCP tools aggregate into
the hub's endpoint (`/__devtools/__mcp`). Without `hub: true` nothing
changes. The standalone `/__vkma/` + FAB setup runs exactly as before,
with or without Vite DevTools present.

## Non-Vite bundlers

**Rsbuild / rspack.** First-class via the `@vkma.dev/devtools/rsbuild`
subpath:

```ts
import { defineConfig } from "@rsbuild/core";
import { pluginReact } from "@rsbuild/plugin-react";
import { vkmaDevtoolsRsbuild } from "@vkma.dev/devtools/rsbuild";

export default defineConfig({
    plugins: [pluginReact(), vkmaDevtoolsRsbuild()],
});
```

Same one-liner as Vite: the `/__vkma/` panel (the RPC bridge rides a
side-car WebSocket, Rsbuild never hands over HTTP upgrades), the
`@vkontakte/vk-bridge → @vkma.dev/bridge` interception, the FAB + collector
injection. Requires `@rsbuild/core` >= 1.0.

For repository-local manual e2e, build the local workspace packages and run
`pnpm --filter @vkma.dev/devtools playground:rsbuild`. The command creates a
minimal disposable app that imports `@vkma.dev/bridge` directly (the adapter
runs with `alias: false`), starts the current local Rsbuild adapter and prints
the app and panel URLs. `VKMA_MCP=1` enables the MCP route. Ctrl+C closes the
server and removes only the temporary directory owned by that run.

**Any other bundler / server.** Import `@vkma.dev/bridge` instead of
`@vkontakte/vk-bridge` (or alias it yourself, skipping imports from inside
the tap package) and mount the panel yourself via `initDevframe`, see
the `vkmaDevframe` export.

## Agent skills

This package ships two [skills for Codex and OpenCode](https://vkma.dev/en/mcp/#vkma-devtools):

- `vkma-devtools` — set up Vite or Rsbuild and troubleshoot panel, client and timeline issues.
- `vkma-devtools-mcp` — connect an agent, inspect a request and wait for a reproduction.

Accept the `create-app` skills prompt or pass `--skills`. In an existing
app, run `npm run skills:sync` if available, or use Node.js 22.20+:

```sh
npx skills sync --include '@vkma.dev/devtools' -a codex -a opencode
```

Linking skills does not enable the [MCP endpoint](https://vkma.dev/en/devtools/mcp/).

## License

MIT.

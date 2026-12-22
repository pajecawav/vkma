# @vkma.dev/devtools

## 0.4.0

### Minor Changes

- e9d5b2f: Copy the filtered Bridge timeline as JSON with paired responses and masked credentials.
- a303211: Add read-only MCP diagnostic prompts, Bridge contracts and client log resources.

### Patch Changes

- 9974517: Ship devtools skills for panel setup and MCP debugging in every starter.
- 7537807: Refresh starter and deployment dependencies and align devtools with Devframe 1.5.
- Updated dependencies [d6513b0]
    - @vkma.dev/bridge@0.3.1

## 0.3.0

### Minor Changes

- fcd4504: Replace the MCP state dump with bounded client discovery, event queries, request inspection and race-free waits.

## 0.2.4

### Patch Changes

- 6475892: Panel: a reload's purged history no longer resurfaces through the stream's replay window (reopened FAB, late tab)
- Updated dependencies [c071b6e]
- Updated dependencies [76ca487]
    - @vkma.dev/bridge@0.3.0

## 0.2.3

### Patch Changes

- af9bf43: Clients: copy a client's original page URL, tokens included
- 974241e: Execute: the form's draft survives the page reload, one per tab
- 8c79bd4: Execute: an event without params clears the previous event's prefilled params
- 43af868: FAB: no browser tap highlight on touch
- fae6033: Narrow panels without horizontal overflow; the FAB overlay is a full-bleed sheet on phones
- e1135f8: Timeline: lighter response indent, wider payload panel

## 0.2.2

### Patch Changes

- c6174fa: New suite mark: the Diamond-V logo glyph replaces the grid glyph (inject FAB).

## 0.2.1

### Patch Changes

- f23dd6b: Legacy (pre-`vk_`) game launch params — `api_id`, `viewer_id`, `sid`, `secret` and friends — are collected on every surface; `appId` falls back to `api_id`, `secret` joins the blurred set

## 0.2.0

### Minor Changes

- da6d594: fabPosition option: initial FAB placement (bottom-left / bottom / bottom-right)
- 603a33f: Ignored events: hide factory noise (ScrollTop, UpdateInsets, SetSupportedHandlers, …) out of the timeline — eye toggle, popover editor, per-row ignore
- 686c201: Extract shared wire types and the client palette into @vkma.dev/protocol and add a ./store subpath export for the extension

### Patch Changes

- e12316e: Exec timeout 20s → 60s (store guard; panel call timeouts follow at 70s)
- a7e2cbe: Execute autocomplete over the bridge catalogue (Base UI Autocomplete) with params stub prefill
- ba8667b: Flat MCP input schema for `vkma:mcp-execute` (plain agent tool, no `arg0` wrapping).
- 6f3a42d: Owner-bound exec settlement, ring byte budget, insert-time registry cap, loop pushes
- Updated dependencies [d6d6398]
- Updated dependencies [631947f]
    - @vkma.dev/bridge@0.2.1

## 0.1.0

### Minor Changes

- a19cfee: feat(devtools): MCP tools (`vkma:mcp-state`, `vkma:mcp-execute`) at `/__vkma/__mcp` for coding agents
- 17e99e0: feat(devtools): Rsbuild adapter (`@vkma.dev/devtools/rsbuild`) — panel on a side-car WS, issuer-aware bridge interception, FAB/collector injection
- bc4778b: feat(devtools): the timeline rides devframe streaming channels — evergreen `live` stream with a 500-chunk replay window (no more snapshot race), lazily-seeded per-client streams for embedded panels
- 2b3d14b: feat(devtools): `hub: true` mounts the panel as a Vite DevTools dock (shared WS/auth, MCP tools aggregate into the hub endpoint)

### Patch Changes

- 143a1f2: fix(devtools): close the panel RPC client on cleanup (reconnect leaked a WebSocket) and surface connection/rpc errors in the status gate
- 0e07fdf: fix(devtools): MCP route off by default — opt in with the `mcp` plugin flag (Vite and Rsbuild adapters)
- 3500684: fix(devtools): GET `/__vkma/__mcp` opened the panel HTML instead of the MCP route — the static SPA fallback ate the bridge's extensionless reserved routes
- ebc4b4c: fix(devtools): make the `vite`/`@devframes/vite` peers optional — Rsbuild consumers no longer need Vite installed
- Updated dependencies [3bddd55]
    - @vkma.dev/bridge@0.2.0

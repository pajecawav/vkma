# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

SPA on React 19 + Tailwind v4, built with Vite, served by devframe at `/__vkma/` (devframe id: `vkma`). Ships inside `@vkma.dev/devtools` alongside the Vite plugin and the node side. Hosted by the user's own Vite dev server via `devframeViteBridge`.

## Users

VK Mini Apps developers running their mini app on a local dev server (Vite). The primary surface is the developer's desktop browser; the same developer also opens the app on a phone over LAN (`192.168.x.x:5173`) or a tunnel and watches the traffic from the desktop.

## Product Purpose

Show the full VK Bridge dialogue (outgoing `send`, incoming events, launch params) of a mini app under development, live, in one timeline — and let the developer call real bridge methods (`execute`) on a selected running client. Execute does not inject synthetic responses or replace the VK environment. Success: the developer never needs the chrome extension or console logging to understand what the app sends and receives.

## Positioning

A devframe-based devtools page (`/__vkma`, like `/__unocss` for UnoCSS) embedded into the app bundle via `@vkma/bridge` (independent VK Bridge with the `onSend`/`onEvent` tap built into the core). Replaces the chrome-extension approach: works inside VK's iframe, in standalone, and from a phone through the same dev server — no extension store, no manual console.

## Operating Context

- User app runs on `vite dev`; the plugin auto-injects the FAB and mounts `/__vkma` on the same port.
- Surfaces: standalone `/__vkma` page in a desktop tab; FAB overlay iframe on the mini app page (same SPA, same RPC data source — single source of truth on the node side).
- Remote: phone connects to the same dev server; OTP auth via magic link printed in the terminal; events from all connected clients are merged with source badges.
- The node side keeps a ring buffer (last N events) so a late-opened `/__vkma` sees history.

## Capabilities and Constraints

- Capture: outgoing `send` (via `@vkma/bridge.onSend`), incoming events (`bridge.subscribe`), launch params from the URL.
- Ledger-style unified timeline (request groups with nested responses, standalone event rows) with type/name filters; colored client badges; execute with target selector in standalone, fixed target in embedded panels.
- Embedded mode: a panel opened on a mini app page (?client= from the FAB) shows only that client's traffic, hides the Clients tab and pins execute to it. Scoping happens on the dev server: the panel session subscribes to its client id and the node routes it only that client's events — other clients' traffic never reaches the panel at all.
- A mini app reload starts a new session — the node side purges that client's history on every surface.
- Auth always on (devframe interactive OTP); `allowedOrigins` widened by the plugin for LAN/tunnel.
- v0.1 ships as a Vite plugin only; other bundlers use manual alias/import later. React is an optional peer dependency of the package.
- Decided: ring buffer keeps the last 500 events per node; FAB is a shadow-DOM button + overlay iframe. On viewports ≤560px the overlay is a full-bleed sheet: it covers the button and closes from the panel header (× or Escape).
- Agent debugging: opt-in MCP exposes five flat tools: `vkma:mcp-list-clients`, `vkma:mcp-query-events`, `vkma:mcp-get-request`, `vkma:mcp-wait-for-events` (read) and `vkma:mcp-execute` (action). The former `vkma:mcp-state` dump is removed. Agents choose a client explicitly, search bounded oldest-first snapshot pages, inspect a send by global sequence and wait without polling with pinned run/session watermarks. All tools respect embedded scope before reading or acting. Execute calls the real bridge once, with no automatic retries.
- MCP is a debugging view of the shared 500-row/~8 MiB ring, not a recording or a source of confirmed request timeouts: an unanswered observed send is not a timeout. History loss, expired cursors, resets, unknown clients and wait timeouts have explicit outcomes. Responses are JSON-safe and at most 64 KiB, with opt-in bounded event payload previews and MCP-only recursive credential/URL redaction. Search sees only redacted previews. Arbitrary free-text secrets cannot be reliably scrubbed; there is no raw bypass, persistence, replay or mock surface. Panel data and auth policy are unchanged.
- Explicit standalone MCP routes add read-only diagnostic prompts and `vkma://` resources. Method contracts load from the Bridge catalogue on demand. Live resources use the existing scoped tools and omit event payloads; the events view selects the last 30 rows of a client before paging.

## Brand Commitments

- Minimalist gray/black/white design à la shadcn.
- `~/code/life/packages/ui` (The Quiet Instrument: neutral near-black primary, system font, color only as semantics) is the binding design reference.
- The inspector extension's UI must not be copied; the SPA UI is written from scratch.
- Themes: light and dark, system default (`prefers-color-scheme`) with a persisted manual toggle.

## Evidence on Hand

- The chrome extension (worktree `vk-mini-app-spy`) as a feature reference (event list, execute, mini-app info) — reference only, not for UI.
- `~/code/life/packages/ui` DESIGN.md and sources as the design-language reference.
- Absent: logo, screenshots, docs page. Do not fabricate.

## Product Principles

1. One source of truth: all events flow through the node side; every surface renders the same data.
2. Zero-friction local: install the plugin, open `/__vkma` — no accounts, no config.
3. The tool recedes: neutral palette, platform type; meaning (request/response/event, error, client) carries the color.
4. Remote is first-class, not a bolt-on: a phone is just another client with a badge.

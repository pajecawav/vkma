# @vkma.dev/inspect

Remote inspector for VK Mini Apps, the vkma.dev devtools panel over WebRTC, for pages neither the dev-server plugin nor the extension can reach: a mini app in the **VK webview on a phone**, a production build, a third-party app.

Two artifacts, one deployment ( [`inspect.vkma.dev`](https://inspect.vkma.dev) once deployed):

- **`/`.** The panel (the same `@vkma.dev/ui` surface the extension renders). Hosts the `DevtoolsStore` and a PeerJS peer in-process; shows the connection snippet, approves incoming pages, streams the timeline, executes bridge calls.
- **`/inspector.js?id=<peer id>`.** A single-file classic script pasted into a mini app page. Dials the panel over a WebRTC DataChannel (PeerJS for signaling only), captures bridge traffic, reports launch params, serves executes.

## Connecting a page

1. Open the panel: the **Connect** button holds the snippet:
    ```html
    <script src="https://inspect.vkma.dev/inspector.js?id=<peer id>"></script>
    ```
2. Put the tag **first in `<head>`**, before the app bundle: vk-bridge freezes its transport references at import, and the inspector must wrap the native bridge first.
3. Load the mini app. The first connection of each page parks behind the approve gate (on by default). Allow / Always allow / Deny in the panel.

A console variant works for a quick look (own pages; vk.com's CSP may block console imports):

```js
import("https://inspect.vkma.dev/inspector.js?id=<peer id>");
```

Loaded late it sees less: only bridge methods that already exist on the page.

## What gets captured

| Environment                    | Outgoing (app → host)                                     | Incoming (host → app) | Execute |
| ------------------------------ | --------------------------------------------------------- | --------------------- | ------- |
| Page runs `@vkma.dev/bridge`   | via the bridge's own tap (authoritative, replay-buffered) | ✓                     | ✓       |
| Android webview                | forward-then-tap wrap of `AndroidBridge`                  | ✓ (`VKWebAppEvent`)   | ✓       |
| iOS webview                    | forward-then-tap wrap of `webkit.messageHandlers`         | ✓                     | ✓       |
| Top-level page, web transport  | wrap of `window.postMessage`                              | ✓ (window `message`)  | ✓       |
| Cross-origin iframe on desktop | ✗ (invisible without the extension)                       | ✓                     | ✓       |

Requests pair with responses by the wire `request_id` (vk-bridge injects it before the transport fires). `VKWebAppSettings` is transport chatter and never appears in the timeline.

## Security posture

- **The peer id is the capability.** Anyone holding it can connect as an inspector and read traffic including launch params (`sign`, `access_token` are blurred in the UI but live on the wire). Keep the snippet out of public repos, or hit **Rotate**.
- **The approve gate is on by default**: new connections wait for approval. “Always allow” remembers the page's private resume credential across reloads in the same tab. Approvals from older versions must be granted again.
- **No TURN, ever.** The ICE config is STUN-only. Relay servers are architecturally absent, and a pair that cannot connect directly fails honestly. Same Wi-Fi always works; many LTE↔broadband pairs do; symmetric NAT does not.
- Signaling rides our own broker (`peer.inspect.vkma.dev`: `deploy/peerjs/compose.yml` on the VPS, published on loopback behind the Caddyfile): it pairs the two sides and sees candidate IPs (metadata), while the data itself is DTLS peer-to-peer. The public PeerJS cloud sat here before; it sits behind Cloudflare, blocked in Russia. STUN stays what it was, Google's public server alone (`ICE_SERVERS` in that file); widening it is a per-network call, see the comment there.

## Commands

```sh
pnpm dev      # panel + inspector on one origin (localhost:3000)
pnpm build    # two passes: dist/index.html… then dist/inspector.js (single file)
pnpm test
pnpm deploy   # build + wrangler deploy (Cloudflare Workers static assets)
pnpm gen:favicon  # public/ icons from the shared logo glyph (commit the result)
pnpm og           # public/og.png from scripts/og.html (commit the result)
```

The second production host is the VPS behind the repo's `deploy/Caddyfile`: the gitignored root `deploy.sh` rsyncs `dist/` there, and `public/_headers` and the Caddyfile carry the same rules — change both. The broker lives only on that VPS (`deploy/peerjs/compose.yml`, installed by hand like the Caddyfile); the Cloudflare host dials it too.

`dist/inspector.js` must stay **one self-contained file** free of ESM-only syntax, since it runs as a plain classic `<script>` and as a console `import()` on foreign pages; `src/inspector/artifact.test.ts` guards that after a build.

The page head (`src/panel/index.html`) is indexable on purpose: title, description, canonical, Open Graph and Twitter tags with the social card at `/og.png`, and the site's tile as the favicon with a raster fallback. Tests fail when a committed icon or the card lags its source.

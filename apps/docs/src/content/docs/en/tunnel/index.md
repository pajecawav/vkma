---
title: "HTTPS tunnel for VK Mini Apps: a VK Tunnel alternative"
description: "Replace VK Tunnel, get a stable HTTPS address for Vite, and open a local mini app in the VK mobile client without deploying."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/tunnel` gives your local server a public HTTPS address. Open it on your phone, share it with a colleague or add it to your VK mini app settings. No deployment is needed.

If you're switching from [VK Tunnel](https://dev.vk.ru/ru/libraries/tunnel), replace `vk-tunnel` with the Vite plugin or the `vkma-tunnel` command and set the new development URL in the VK dashboard.

Anyone with the link can access the server. The default provider has no authentication. Do not expose a server containing data that others must not see.

## Quick start

You need Node.js 22.18 or later. Install the package in your project:

```sh
npm install -D @vkma.dev/tunnel
# or: pnpm add -D / yarn add -D / bun add -D
```

Add `vkmaTunnel()` to the plugin list in your existing Vite config:

```ts
// vite.config.ts
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";

export default {
    plugins: [vkmaTunnel()],
};
```

```sh
npm run dev
```

Open the HTTPS address from the terminal on your phone. The plugin detects Vite's port:

```text
  ➜  Local:   http://localhost:5173/
  ➜  tunnel  →  https://4bznf5jcbkct.opentunnel.xyz  (profile my-app · localhost:5173)
```

On the first run, certificate issuance can take several minutes. Wait for the address to appear. OpenTunnel uses the same URL on subsequent runs.

Code changes update through HMR. To view a finished build, run `npm run build`, then `npm run preview`. The plugin also works with `vite preview`.

Stopping Vite closes the tunnel. If the tunnel connection drops, the local dev server keeps running.

## Open the app inside VK

1. Open [Settings → Placement](https://dev.vk.ru/ru/mini-apps/settings/general/placement) in your mini app dashboard.
2. Enable development mode for the platform you want to test. For the VK mobile client, configure the mobile app platform. Paste the HTTPS address from the terminal into the development URL field and save.
3. Open the mini app's own link from the dashboard as an administrator. On your phone, send the link to Favorites and open it in the VK mobile client. Opening the HTTPS URL directly checks that the server is reachable; opening the mini app's link checks the VK Bridge integration.

## A server without Vite

Start your local server, then open a second terminal in the project directory:

```sh
npx vkma-tunnel --port 3000
```

Replace `3000` with your server's port. Do not run the plugin and CLI at the same time for one profile. See the [CLI reference](/en/tunnel/cli/) for all commands. To control a tunnel from a script, use [`createTunnel`](/en/tunnel/node-api/).

## Choosing a provider

| Provider                                           | Address                               | What you need                                               |
| -------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------- |
| [OpenTunnel](/en/tunnel/opentunnel/), the default  | Stable `https://<id>.opentunnel.xyz`  | No account                                                  |
| [Cloudflare Quick Tunnel](/en/tunnel/cloudflared/) | New `*.trycloudflare.com` on each run | Installed `cloudflared`                                     |
| [Cloudflare with a token](/en/tunnel/cloudflared/) | Stable address on your domain         | `cloudflared`, a Cloudflare account and a configured tunnel |

Use Quick Tunnel for a one-time check. Choose a stable URL for your VK app settings.

## If the tunnel does not work

| Problem                                                                       | What to do                                                                                                            |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The first run keeps showing `waiting-certificate…`                            | Wait for certificate issuance, which can take several minutes                                                         |
| The route is occupied or the connection is recovering after a network failure | Check for another running tunnel and follow the [OpenTunnel instructions](/en/tunnel/opentunnel/#dropped-connections) |
| Vite returns `403 Blocked request`                                            | Check the [Host header settings](/en/tunnel/config/#host-header)                                                      |

To stop providing access, stop the tunnel. To change a stable OpenTunnel address, [reset its profile](/en/tunnel/opentunnel/#profiles). This does not change a Cloudflare tunnel's address.

## Next

- [Plugin options and configuration](/en/tunnel/config/)
- [OpenTunnel profiles and stable addresses](/en/tunnel/opentunnel/)
- [Cloudflare Tunnel setup](/en/tunnel/cloudflared/)
- [CLI commands](/en/tunnel/cli/)
- [Node API](/en/tunnel/node-api/)
- [Agent skill for testing on a phone](/en/mcp/#vkma-tunnel)

## Links

- [npm: @vkma.dev/tunnel](https://www.npmjs.com/package/@vkma.dev/tunnel)

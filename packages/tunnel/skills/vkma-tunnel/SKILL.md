---
name: vkma-tunnel
description: Open a local VK Mini App or game on a phone over HTTPS with @vkma.dev/tunnel, replace vk-tunnel, configure the Vite plugin or CLI, and troubleshoot stable URLs, route conflicts or Vite 403 errors.
---

# Test a local build inside VK

Start with the app's local URL. Check that the intended page and its assets
load there. Note the actual port, bind address and any base path. The tunnel
exposes the server publicly. If devtools MCP is enabled, use token
authentication or disable it before starting the tunnel.

## Choose one tunnel owner

Inspect `vite.config.*`, the project scripts and `vkma-tunnel.config.*`.
Replace an old `vk-tunnel` launch command rather than running both.

- **Vite:** in a starter, change the existing `enabled: false` to `true`
  and restart Vite. Otherwise add the plugin to the existing list:

```ts
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";

export default {
    plugins: [vkmaTunnel({ enabled: true, qr: true })],
};
```

The plugin follows the port Vite actually binds. A `port` in the tunnel
config file doesn't retarget the plugin.

- **CLI:** leave the plugin off. Start the server, then run the installed CLI
  from the app directory in a second terminal. The starter's `npm run tunnel`
  targets 5173. For a server on 5174, use:

```sh
npx vkma-tunnel --port 5174 --qr
```

OpenTunnel keeps a stable URL per profile, by default derived from the project
directory name. The first certificate can take several minutes. For a one-off
URL with `cloudflared` already installed, add `--provider cloudflared` to
the CLI command. A Quick Tunnel's URL can change on reconnect.

## Verify the two links

1. Open the printed HTTPS URL on the phone, including the app's base path.
   Check a visible local edit. A direct browser visit tests the tunnel.
2. In VK Placement, enable development mode for the target platform. Set its
   **development URL** to that address. The VK mobile app and mobile website
   have separate settings.
3. Open the **app's VK link** as an administrator in the target client.
   Verify the same edit and a `VKWebAppInit` reply. If only step 1 worked,
   check the active account, platform and URL before changing tunnel settings.

## Diagnose the failing hop

- **Local page works, HTTPS fails:** for a saved profile, compare
  `npx vkma-tunnel list` and `npx vkma-tunnel status` with the server's
  address. Check the target port and IPv4 vs IPv6 binding.
- **Route conflict:** check the reported owner. Stop a duplicate CLI or
  plugin. After an interrupted connection, let the old route expire.
  For simultaneous projects with the same folder name, choose distinct
  `--profile` names. `reset` discards the OpenTunnel identity and URL;
  reserve it for intentional rotation.
- **Vite 403:** check whether `hostRewrite` was disabled. Restore the
  default or allow the specific public hostname in `server.allowedHosts`
  and restart Vite. For a named Cloudflare tunnel, check its origin Host
  settings. Keep the hostname check enabled.

Stop the CLI or Vite when testing ends. Report which links and devices
were checked and whether the development URL needs restoring.

## References

- VK Placement for [mini apps](https://dev.vk.ru/ru/mini-apps/settings/general/placement) and [games](https://dev.vk.ru/ru/games/settings/general/placement) — find the development URL for the target client.
- [Vite and Host settings](https://vkma.dev/en/tunnel/config.md), [OpenTunnel profiles](https://vkma.dev/en/tunnel/opentunnel.md) and [Cloudflare modes](https://vkma.dev/en/tunnel/cloudflared.md) — check provider-specific behavior.
- [Devtools MCP](https://vkma.dev/en/devtools/mcp.md) — check the tunnel's authentication setup before exposing live Bridge access.

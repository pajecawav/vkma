---
title: "Cloudflare Tunnel"
description: "The package's second provider: a one-time URL without an account or a stable domain through a token from the Cloudflare dashboard."
sidebar:
    order: 2
    label: "Cloudflare Tunnel"
---

To use Cloudflare, install [cloudflared](https://developers.cloudflare.com/tunnel/downloads/) and add it to `PATH`. `@vkma.dev/tunnel` does not install it automatically.

| Mode         | When to use it                            | Requirements                                     |
| ------------ | ----------------------------------------- | ------------------------------------------------ |
| Quick Tunnel | A one-time check with a temporary address | No account                                       |
| Token        | A permanent address in VK app settings    | Cloudflare account, domain and configured tunnel |

## Quick Tunnel: a URL without an account

```sh
npx vkma-tunnel --provider cloudflared
# or in vite.config.ts: vkmaTunnel({ provider: "cloudflared" })
```

Open the `https://<name>.trycloudflare.com` address from the terminal. Startup may take about a minute. If the address does not respond yet, wait briefly and try again.

The URL changes on each run and may change on reconnection. OpenTunnel profile data is preserved. In this package mode, anyone with the link can access the server.

[Quick Tunnel limits](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/): up to 200 in-flight requests, then a `429` response. SSE is not supported and availability is not guaranteed.

## Token: a stable domain

1. Create a tunnel in the [Cloudflare dashboard](https://one.dash.cloudflare.com/).
2. Add a public hostname, such as `app.example.com`, and point it at your local server, such as `http://localhost:5173`.
3. Copy the connection token and pass it through an environment variable:

```sh
export TUNNEL_TOKEN="<token from the dashboard>"
npx vkma-tunnel --provider cloudflared --cloudflared-mode token --cloudflared-hostname app.example.com
```

```ts
// vite.config.ts
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";

export default {
    plugins: [
        vkmaTunnel({
            provider: "cloudflared",
            cloudflared: { mode: "token", hostname: "app.example.com" },
        }),
    ],
};
```

For the plugin, start Vite with the same `TUNNEL_TOKEN` variable. Do not commit the token, even though the `cloudflared.token` field is supported.

If OpenTunnel already owns the profile, choose another name through `--profile` or the `profile` option. Do not reset a working profile to change providers.

## The Host header

Quick Tunnel usually needs no additional Vite settings. The package sets a `Host` header accepted by the local server.

If you disable rewriting with `hostRewrite: false` or `--no-host-rewrite`, allow the temporary-address suffix:

```ts
// vite.config.ts
export default {
    server: { allowedHosts: [".trycloudflare.com"] },
};
```

In token mode, set the route's `Host header` in Cloudflare to `localhost:5173` or add your public domain to `server.allowedHosts`. Replace 5173 with your port. The package's `hostRewrite` option does not rewrite the header in this mode.

## If the connection drops

The package uses `http2` by default. Do not switch to `quic` if your network blocks UDP. To select that transport explicitly, use `cloudflared: { protocol: "quic" }`.

## Next

- [OpenTunnel](/en/tunnel/opentunnel/)
- [CLI flags](/en/tunnel/cli/)
- [Quick start](/en/tunnel/)

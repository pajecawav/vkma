---
title: "The vkma-tunnel configuration"
description: "The vkma-tunnel.config.ts file: discovery, the priority of settings, provider sections."
sidebar:
    order: 4
    label: "Configuration"
---

The CLI and plugin look for `vkma-tunnel.config.{ts,mts,js,mjs,json}` in the project directory, then its parents. The first file wins. CLI flags and plugin options override the file, followed by defaults.

## Example

```ts
// vkma-tunnel.config.ts
import { defineTunnelConfig } from "@vkma.dev/tunnel";

export default defineTunnelConfig({
    provider: "opentunnel",
    port: 5173,
    profile: "my-app",
    opentunnel: {
        route: "@",
    },
});
```

A TypeScript config works without a build: Node >= 22.18 runs TypeScript directly.

## Top level and provider sections

Common settings go at the top level. Provider settings go in the `opentunnel` or `cloudflared` section. If you choose `opentunnel`, you cannot add a `cloudflared` section, and vice versa.

| Key        | Meaning                                                    |
| ---------- | ---------------------------------------------------------- |
| `provider` | `opentunnel` (default) or `cloudflared`                    |
| `port`     | the local port, 5173 by default                            |
| `host`     | the local host, `localhost` by default                     |
| `profile`  | saved profile name, defaults to the project directory name |

The file's `port` and `host` apply to the CLI. In the Node API, pass them explicitly to `createTunnel`. The plugin connects to its own Vite server by default and starts config discovery at the Vite project root.

Use the file, flags or plugin options for other settings. Environment variables support a Cloudflare token in `TUNNEL_TOKEN` and a self-hosted OpenTunnel server address in `OPENTUNNEL_API`.

The keys of the sections are described on the provider pages: [OpenTunnel](/en/tunnel/opentunnel/), [Cloudflare Tunnel](/en/tunnel/cloudflared/).

## Vite plugin options

Pass settings to `vkmaTunnel()`:

```ts
// vite.config.ts
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";

export default {
    plugins: [vkmaTunnel({ profile: "my-app", qr: true })],
};
```

| Option                      | Default                      | Purpose                                                  |
| --------------------------- | ---------------------------- | -------------------------------------------------------- |
| `enabled`                   | `true`                       | `false` disables tunnel startup                          |
| `config`                    | Automatic discovery          | Explicit path to a config file                           |
| `provider`                  | `"opentunnel"`               | Select a provider                                        |
| `profile`                   | Project directory name       | Select a saved profile                                   |
| `qr`                        | `false`                      | Show a QR code of the address in the terminal            |
| `open`                      | `false`                      | Open the address in the desktop browser                  |
| `keepAlive`                 | `true`                       | Periodic requests to keep the connection active          |
| `hostRewrite`               | `true`                       | Rewrite the `Host` header, see below                     |
| `port`, `host`              | Vite's port and `localhost`  | Override the local server address to forward requests to |
| `opentunnel`, `cloudflared` | Selected provider's settings | The same fields as the provider section in the file      |

Plugin options override the file. The `port` and `host` fields in the file do not change the server address the plugin uses.

## Host header

By default, OpenTunnel and Cloudflare Quick Tunnel rewrite `Host`, so you do not need to change `server.allowedHosts` in Vite.

If your server needs the public `Host`, pass `hostRewrite: false` to the plugin or `--no-host-rewrite` to the CLI. Then allow the public hostname in Vite:

```ts
// vite.config.ts
export default {
    server: {
        allowedHosts: ["your-id.opentunnel.xyz"],
    },
};
```

Replace the hostname with your tunnel's address, without `https://`. `vite preview` uses `server.allowedHosts` by default, but you can set a separate list in `preview.allowedHosts`. Do not use `allowedHosts: true` to allow every hostname.

If a new OpenTunnel profile received its address after Vite started, restart the server after configuring it. The plugin also adds a saved profile's hostname to the allowlist on the next run.

For Cloudflare Quick Tunnel, allow the `.trycloudflare.com` suffix. In Cloudflare token mode, configure the header in the Cloudflare dashboard. Both cases are covered on the [Cloudflare Tunnel page](/en/tunnel/cloudflared/).

## Autocomplete in JSON

Add `$schema` to a JSON config, and the editor suggests the keys:

```jsonc
// vkma-tunnel.config.json
{
    "$schema": "https://unpkg.com/@vkma.dev/tunnel/schema/vkma-tunnel.config.schema.json",
    "provider": "opentunnel",
}
```

The package ships the schema as `@vkma.dev/tunnel/schema`.

## Next

- [CLI flags](/en/tunnel/cli/)
- [Node API options](/en/tunnel/node-api/)
- [OpenTunnel settings](/en/tunnel/opentunnel/)
- [Cloudflare Tunnel settings](/en/tunnel/cloudflared/)

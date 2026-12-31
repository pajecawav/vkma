---
title: "The vkma-tunnel CLI: commands and flags"
description: "A tunnel from the terminal to any local server: commands, flags, exit codes."
sidebar:
    order: 3
    label: "CLI"
---

Start your local server, then run `vkma-tunnel` in a second terminal. The CLI does not require Vite and works with any local HTTP server.

## Running

```sh
npx @vkma.dev/tunnel                        # expose http://localhost:5173
npx @vkma.dev/tunnel --provider cloudflared # a one-time URL, no account
```

With the package installed the command is shorter, and the flags are the same:

```sh
npm install -D @vkma.dev/tunnel
# or: pnpm add -D / yarn add -D / bun add -D
```

```sh
npx vkma-tunnel --port 3000 --qr
```

Replace `3000` with your server's port. `--qr` shows a QR code to open on your phone. Ctrl+C stops the tunnel, not the local server.

## Commands

| Command                                      | What it does                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `vkma-tunnel [run] [flags]`                  | starts the tunnel and prints its URL, Ctrl+C stops it                            |
| `vkma-tunnel reset [--profile name] [--all]` | Delete saved profile data                                                        |
| `vkma-tunnel list [--json]`                  | shows stored profiles, their URLs and the addresses of the local servers         |
| `vkma-tunnel status [profile] [--json]`      | shows the stored identity and the result of probing the local server and the URL |

Without a subcommand, `run` is executed. `help` and `version` are also available.

Resetting an OpenTunnel profile changes its URL on the next run. Resetting a Cloudflare profile deletes the local record, not the tunnel in your Cloudflare account.

## Flags

| Flag                | Meaning                                                               |
| ------------------- | --------------------------------------------------------------------- |
| `--provider <name>` | the provider: `opentunnel` (default) or `cloudflared`                 |
| `--port <1-65535>`  | the local port, 5173 by default                                       |
| `--host <addr>`     | the local host, `localhost` by default                                |
| `--profile <name>`  | Saved profile name, defaults to the project directory name            |
| `--config <path>`   | an explicit config file, discovery is skipped                         |
| `--qr`              | print a QR code of the tunnel URL                                     |
| `--open`            | open the tunnel URL in the browser                                    |
| `--no-keepalive`    | disable the periodic request that keeps the connection from idling    |
| `--no-host-rewrite` | Pass the public `Host` header to the local server                     |
| `--json`            | output for programs: lifecycle events line by line (NDJSON) for `run` |
| `--quiet`, `-q`     | errors only, the URL is still printed                                 |
| `--no-color`        | no colors (`NO_COLOR` is honored too)                                 |
| `--help`, `-h`      | help                                                                  |
| `--version`, `-V`   | version                                                               |

Flags accept the `--flag=value` form. An unknown flag, or a flag without a value, is an error, not something the CLI ignores.

### Provider flags

Pass settings for the selected provider with its corresponding flags:

| Flag                     | Key                    | Meaning                                                 |
| ------------------------ | ---------------------- | ------------------------------------------------------- |
| `--opentunnel-route`     | `opentunnel.route`     | `"@"` (default) or a subdomain label                    |
| `--opentunnel-api`       | `opentunnel.api`       | a self-hosted opentunnel server                         |
| `--cloudflared-mode`     | `cloudflared.mode`     | `quick` (default) or `token`                            |
| `--cloudflared-hostname` | `cloudflared.hostname` | the public hostname of a named tunnel                   |
| `--cloudflared-protocol` | `cloudflared.protocol` | `http2` (default) or `quic`                             |
| `--cloudflared-binary`   | `cloudflared.binary`   | the `cloudflared` executable on `PATH`, or a path to it |

Use `TUNNEL_TOKEN` for a Cloudflare token, not a command argument. Arguments may be visible to other processes.

## Vite without the plugin

OpenTunnel and Cloudflare Quick Tunnel need no Vite config changes. If you disable `Host` rewriting or use Cloudflare token mode, check the [Host header settings](/en/tunnel/config/#host-header).

## Exit codes

| Code  | Meaning              |
| ----- | -------------------- |
| `0`   | success              |
| `1`   | config or user error |
| `2`   | network              |
| `130` | aborted              |

## Next

- [Configuration](/en/tunnel/config/)
- [OpenTunnel profiles](/en/tunnel/opentunnel/)
- [Cloudflare Tunnel](/en/tunnel/cloudflared/)
- [Node API](/en/tunnel/node-api/)

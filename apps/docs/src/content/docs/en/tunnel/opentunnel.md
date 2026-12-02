---
title: "OpenTunnel: a stable address without an account"
description: "The default provider: the address stays the same between runs, no account is needed, the key stays on your machine."
sidebar:
    order: 1
    label: "OpenTunnel"
---

OpenTunnel is the default provider. It needs no account and issues HTTPS certificates automatically. Follow the [quick start](/en/tunnel/) to use it with Vite.

## A stable address

The address `https://<id>.opentunnel.xyz` stays the same between runs of one profile. You can add it to your VK mini app settings.

By default, the profile uses the project directory's name. For a name without Latin letters or digits, the package creates a profile named `project-<hash>`.

Profile data is stored on your machine at `$XDG_DATA_HOME/vkma/tunnel/<profile>.json` with mode `0600`. Deleting this file loses the previous address.

## The first run

Certificate issuance can take several minutes. While the terminal shows `waiting-certificate…`, wait for it to finish. Do not reset the profile to speed up startup.

## Profiles

```sh
npx vkma-tunnel --profile my-app
```

An explicit profile name keeps your choice of address when you rename the directory. Use a different name for another project.

To list saved profiles:

```sh
npx vkma-tunnel list
```

To change the address, stop the tunnel and delete the selected profile's data:

```sh
npx vkma-tunnel reset --profile my-app
```

The next run issues a new URL. Update old links and the address in your VK app settings. `reset --all` deletes data for every profile.

A profile created for Cloudflare token mode cannot be used for OpenTunnel. Choose another name with `--profile` to keep the existing settings.

## Your own address and server

Put settings in the `opentunnel` section of the [config](/en/tunnel/config/). Corresponding CLI flags are also available:

| Setting | Flag                 | Meaning                                                                                                                        |
| ------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `route` | `--opentunnel-route` | `"@"` (default) gives `https://<id>.opentunnel.xyz`; a subdomain label gives `https://<label>.<id>.opentunnel.xyz`             |
| `api`   | `--opentunnel-api`   | a self-hosted opentunnel server, for example `https://opentunnel.example`; the `OPENTUNNEL_API` environment variable works too |

## Speed

Requests pass through the OpenTunnel service, so responses can be slower than on your local server. If latency interferes with debugging, try [Cloudflare Tunnel](/en/tunnel/cloudflared/) and compare it on your network.

## Dropped connections

If the terminal reports `route held by another bridge (@), taking over…`, check whether another tunnel is running with the same profile. For example, a CLI in a second terminal and the Vite plugin may be using one address. Stop the extra process or set a different profile.

If no other process is running and the message appeared after a network failure, wait for automatic reconnection. There is no need to reset the profile.

By default, the CLI and plugin send a small request every 20 seconds to keep the connection active. Disable these requests with `--no-keepalive` or `keepAlive: false`.

## Next

- [Quick start with Vite](/en/tunnel/)
- [Cloudflare Tunnel](/en/tunnel/cloudflared/)
- [Configuration](/en/tunnel/config/)

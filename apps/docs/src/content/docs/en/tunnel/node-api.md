---
title: "Node API: createTunnel"
description: "createTunnel for scripts and builds: options, events and the fields of the tunnel handle."
sidebar:
    order: 5
    label: "Node API"
---

Use `createTunnel` in a script or server app when you need to start and stop a tunnel from code. The local HTTP server must already be running.

## Creating a tunnel

```ts
// tunnel.mts
import { createTunnel } from "@vkma.dev/tunnel";

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());

const tunnel = await createTunnel({
    port: 5173,
    signal: controller.signal,
    onEvent(event) {
        if (event.type === "reconnecting") console.warn("Tunnel reconnecting");
    },
});

console.log(tunnel.primaryUrl);
await tunnel.closed;
```

The `createTunnel` promise returns a tunnel object after connecting. In this example, Ctrl+C aborts the signal and stops the tunnel. To stop it explicitly, call `await tunnel.close()`.

`tunnel.closed` settles when the tunnel stops and rejects on a fatal error.

## Options

`port` is required. You can also pass `provider`, `host`, `profile` and a provider section with the same fields as the [config](/en/tunnel/config/).

`createTunnel` does not discover or load a config file automatically. Pass settings explicitly.

| Option        | Meaning                                                                            |
| ------------- | ---------------------------------------------------------------------------------- |
| `signal`      | an `AbortSignal`, aborting it stops the tunnel                                     |
| `onEvent`     | a function that receives every tunnel event                                        |
| `onProgress`  | a function that receives the stage of the connection                               |
| `onWarning`   | a function that receives warnings                                                  |
| `keepAlive`   | the periodic request against an idle connection, `true` by default                 |
| `hostRewrite` | Rewrite the `Host` header, enabled by default                                      |
| `dataDir`     | Profile storage directory                                                          |
| `cwd`         | Directory used for the default profile name and relative `cloudflared.binary` path |
| `pid`         | Process ID for conflict diagnostics, defaults to `process.pid`                     |

## Address and status

| Field or method | Purpose                            |
| --------------- | ---------------------------------- |
| `primaryUrl`    | Public URL of the selected route   |
| `hostname`      | Public hostname without a protocol |
| `urls`          | URLs for all routes                |
| `status()`      | Current connection state           |

Read the address again after `url-changed`. This matters for Cloudflare Quick Tunnel, where reconnection can change the URL.

## Events

Events are read from `tunnel.events` or through `onEvent`. The main ones:

| Event            | When                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------- |
| `connecting`     | the package is connecting, `attempt` counts the tries                                 |
| `connected`      | the tunnel is up, `routes` lists its routes                                           |
| `reconnecting`   | the connection was lost, the package reconnects after `delayMs`                       |
| `route-conflict` | the service still holds the route for the previous session, the package takes it over |
| `url-changed`    | the URL changed under the same tunnel handle                                          |
| `stopped`        | the tunnel stopped; `error` is set when an error was the cause                        |

Some events, `route-conflict` for one, reach `onEvent` before the `createTunnel` promise resolves. The handler has to work without the tunnel handle.

## Next

- [Running from the terminal](/en/tunnel/cli/)
- [Connecting to Vite](/en/tunnel/)
- [Provider settings](/en/tunnel/config/)

---
title: "Devtools MCP: tools for AI agents"
description: "The vkma:mcp-state and vkma:mcp-execute tools for AI agents at /__vkma/__mcp."
sidebar:
    order: 4
    label: "MCP"
---

MCP lets an agent read the bridge log and call methods in the app. The server is off by default. Enable it in the plugin:

```ts
vkmaDevtools({ mcp: true }); // or vkmaDevtoolsRsbuild({ mcp: true })
```

The default server URL is `http://localhost:5173/__vkma/__mcp`, using Streamable HTTP. If your port or `base` differs, change the client URL.

## Trust modes

With `mcp: true`, the server accepts connections only from your machine with a local `Origin`, such as `http://localhost:5173`. Even non-browser clients must send this header.

For access through a LAN or tunnel, allow the required origin and configure a token:

```ts
vkmaDevtools({
    mcp: {
        allowedOrigins: ["https://my-tunnel.example"],
        authorization: "Bearer <your-token>",
    },
});
```

In the client, send `Origin: https://my-tunnel.example` and `Authorization: Bearer <your-token>`. Do not commit the real token.

| Server response | What to check                                            |
| --------------- | -------------------------------------------------------- |
| `403`           | The `Origin` header and whether remote access is allowed |
| `401`           | The `Authorization` header and token                     |

`allowedOrigins: false` disables the Origin check and the local-address restriction. Do not expose this mode publicly without authentication.

The `path` field (default `__mcp`) changes the route segment; `instructions` adds a hint for the agent in `initialize`.

## Connecting an agent

Add an HTTP server to your MCP client. This local connection example is for clients configured with `mcpServers`. Field names may differ in other clients:

```json
{
    "mcpServers": {
        "vkma": {
            "url": "http://localhost:5173/__vkma/__mcp",
            "headers": {
                "Origin": "http://localhost:5173"
            }
        }
    }
}
```

## Tools

| Tool               | Purpose                                                  |
| ------------------ | -------------------------------------------------------- |
| `vkma:mcp-state`   | Return connected pages and the last 500 bridge events    |
| `vkma:mcp-execute` | Call a method on a selected page and return the response |

First get a `clientId` from `vkma:mcp-state`, then call `vkma:mcp-execute`:

```json
{
    "clientId": "<id from mcp-state>",
    "name": "VKWebAppGetUserInfo",
    "params": {}
}
```

The agent receives real app data, including launch parameters. Execute can change app state. Connect only trusted agents.

With `hub: true` (see [Vite DevTools dock](/en/devtools/vite/#vite-devtools-dock)) the MCP server is available at `/__devtools/__mcp`, and the `mcp` option is ignored.

## Next

- [Using the panel](/en/devtools/panel/)
- [Vite setup](/en/devtools/vite/)
- [Rsbuild setup](/en/devtools/rsbuild/)

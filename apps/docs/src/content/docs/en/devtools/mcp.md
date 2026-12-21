---
title: "Devtools MCP: tools for AI agents"
description: "Search, correlate and wait for VK Bridge events with five focused MCP tools."
sidebar:
    order: 4
    label: "MCP"
---

MCP lets an agent read the bridge log and call methods in the app. In standalone mode, the server is off by default. For local debugging without a tunnel, enable it in the plugin:

```ts
vkmaDevtools({ mcp: true }); // or vkmaDevtoolsRsbuild({ mcp: true })
```

The default server URL is `http://localhost:5173/__vkma/__mcp`, using Streamable HTTP. If your port or `base` differs, change the client URL.

MCP reads the same log as the [panel](/en/devtools/panel/), but masks credentials and limits response sizes.

## Trust modes

With `mcp: true`, the server checks that the immediate connection comes from a loopback address and that `Origin` is local, such as `http://localhost:5173`. Behind a tunnel, the server may see the local proxy instead of the original client. Non-browser clients can set any `Origin`, so this check does not replace authentication. The panel's one-time code does not protect the MCP HTTP endpoint.

If you only need the tunnel to open the mini app, leave `mcp: false`. If you need MCP on that same server, set a long random token in the server-side `VKMA_MCP_TOKEN` environment variable. This example keeps MCP off if the variable is missing or empty:

```ts
const token = process.env.VKMA_MCP_TOKEN?.trim();

vkmaDevtools({
    mcp: token
        ? {
              allowedOrigins: ["https://my-tunnel.example"],
              authorization: token,
          }
        : false,
});
```

Replace `https://my-tunnel.example` with your tunnel's origin. In the config, `authorization` holds the token value alone. In the MCP client, send `Origin: https://my-tunnel.example` and `Authorization: Bearer <your-token>`. Keep the token out of the repository.

| Server response | What to check                                                                  |
| --------------- | ------------------------------------------------------------------------------ |
| `403`           | Whether `Origin` is allowed; with `mcp: true`, whether the connection is local |
| `401`           | Whether `Authorization: Bearer …` is present and the token value matches       |

An explicit `mcp.allowedOrigins` list disables the peer-address check. Setting `mcp.allowedOrigins: false` also disables the `Origin` check. For tunnel or LAN access, configure a token in either case.

With [`hub: true`](/en/devtools/vite/#vite-devtools-dock), Vite DevTools owns MCP: its `/__devtools/__mcp` endpoint can turn on automatically, and the `mcp` option in `vkmaDevtools` is ignored. To disable MCP in this mode, set `DevTools({ mcp: false })`.

The `path` field (default `__mcp`) changes the route segment; `instructions` adds a hint for the agent in `initialize`.

## Connecting an agent

Add an HTTP server to your MCP client. This local connection example is for clients configured with `mcpServers`. Field names may differ in other clients:

```json
{
    "mcpServers": {
        "vkma": {
            "type": "http",
            "url": "http://localhost:5173/__vkma/__mcp",
            "headers": {
                "Origin": "http://localhost:5173"
            }
        }
    }
}
```

## Tools

Pass flat JSON objects without an `{ "arg0": … }` wrapper. Use client listing and event queries instead of the removed `vkma:mcp-state`.

| Tool                       | Purpose                                                  | Required input                               |
| -------------------------- | -------------------------------------------------------- | -------------------------------------------- |
| `vkma:mcp-list-clients`    | List clients and the log watermark                       | `{}`                                         |
| `vkma:mcp-query-events`    | Search a selected client's events                        | `clientId`                                   |
| `vkma:mcp-get-request`     | Inspect a send, its response, duration and nearby events | `clientId`, `requestSeq`                     |
| `vkma:mcp-wait-for-events` | Wait for matching events after a watermark               | `clientId`, `runId`, `sessionId`, `afterSeq` |
| `vkma:mcp-execute`         | Call the real bridge in the app                          | `clientId`, `name`                           |

The first four tools only read data. Execute can change app state; never automatically retry a call with an uncertain result.

### Filters and options

`list-clients` returns shared `runId` and `lastSeq` values. Each client includes `clientId`, `sessionId`, `online`, `bridge`, `platform`, a URL and launch parameters with credentials masked. You always select the client explicitly.

`query-events` and `wait-for-events` accept:

| Parameter        | Behavior                                                       |
| ---------------- | -------------------------------------------------------------- |
| `kind`           | `send`, `response` or `event`                                  |
| `name`           | Exact event name                                               |
| `ok`             | `true` or `false`, the call outcome                            |
| `query`          | Case-insensitive literal text search, not a regular expression |
| `since`, `until` | Inclusive bounds on page event timestamps                      |
| `limit`          | From 1 to 100 events, default 30                               |
| `includePayload` | Include event contents, default `false`                        |

`query-events` returns events oldest first. For the next page, pass its `cursor` with the same filters and options.

`get-request` takes the send's global `seq` as `requestSeq`, not its local `id`. Pass `runId` and `sessionId` to detect stale targets. `contextBefore` and `contextAfter` set the number of nearby events: default 2, range 0–10. Here, `includePayload` defaults to `true`.

`wait-for-events` checks retained events first, then waits for new ones. `timeoutMs` ranges from 0 to 30000 ms and defaults to 10000. It does not accept a `cursor`. At most 32 calls can wait concurrently.

`execute` accepts an optional `params` object. It calls the bridge once and waits for the result rather than injecting a synthetic response.

Selector/filter strings are limited to 512 characters (`cursor`: 8192); sequence numbers must be non-negative safe integers (`requestSeq` starts at 1). Malformed inputs, unknown fields and mismatched or damaged cursors are validation errors. An embedded session can access only its own client.

### Debugging workflow

1. Call `vkma:mcp-list-clients` with `{}`, choose a client and retain its `runId`, `sessionId` and `lastSeq`.
2. Search with `vkma:mcp-query-events`:

```json
{
    "clientId": "chosen-client",
    "kind": "response",
    "ok": false,
    "limit": 10,
    "includePayload": true
}
```

3. Find the send with `query-events` and `kind: "send"`. A response's `reqId` matches the send's `id` within the same client and session. Pass the send's global `seq` as `requestSeq` to `vkma:mcp-get-request`:

```json
{
    "clientId": "chosen-client",
    "requestSeq": 120,
    "runId": "run-from-list-clients",
    "sessionId": "session-from-list-clients"
}
```

Replace `120` with the matching `seq`. The result includes the send, its paired response, `durationMs` and nearby events. Timestamps from different pages are not a shared clock; negative durations return `null`.

4. Arm `vkma:mcp-wait-for-events` from the saved watermark before reproducing the action:

```json
{
    "clientId": "chosen-client",
    "runId": "run-from-list-clients",
    "sessionId": "session-from-list-clients",
    "afterSeq": 123,
    "name": "VKWebAppGetUserInfoResult",
    "timeoutMs": 10000
}
```

Replace `123` with the saved `lastSeq`. Start the wait alongside reproducing the action; do not wait for it to finish before performing the action. Retained events are checked too. For the next wait, use `nextAfterSeq`, not `lastSeq`, to avoid skipping matches beyond a result limit.

To call a method, pass this to `vkma:mcp-execute`:

```json
{
    "clientId": "chosen-client",
    "name": "VKWebAppGetUserInfo",
    "params": {}
}
```

### Outcomes and retention

Successful `list-clients` and `query-events` calls return `status: "ok"`. Query results include `events`, snapshot `lastSeq`, retained `seq` bounds, `droppedThrough`, `incompleteHistory` and a `cursor` (or `null`). New events are not added to an existing snapshot.

| Status                          | Meaning and next step                                              |
| ------------------------------- | ------------------------------------------------------------------ |
| `expired`                       | Unread events were evicted. Start a fresh query                    |
| `reset`                         | The server or page session changed. Refresh clients and watermarks |
| `answered`                      | A response was found for the send                                  |
| `unanswered-observed`           | No retained response; this does not confirm a call timeout         |
| `missing-request`, `wrong-kind` | The send was not found or `requestSeq` points to a non-send event  |
| `history-loss`                  | Some required history was lost                                     |
| `matched`                       | The wait found events                                              |
| `timeout`                       | The wait expired; `wait-for-events` returns an empty event list    |
| `waiter-limit`                  | The concurrent wait limit was reached                              |
| `unknown-client`, `forbidden`   | The client is unknown or inaccessible to this session              |

Execute uses `ok`, `error`, `no-client`, `forbidden` and `timeout`. An event wait timing out does not mean a bridge request timed out. `afterSeq` must not exceed the current `lastSeq`.

The log retains at most 500 events and approximately 8 MiB across all clients. Reloading a page removes its history. An empty query page after history loss does not prove that no events occurred. After a server restart, discard old `runId` values and cursors. There is no disk recording, response mocking or event replay.

### Redaction and response budgets

Every response is converted to JSON and limited to 64 KiB. Credential fields are masked case-insensitively, including in nested objects: `token`, `sign`, `auth_key`, `sid`, `secret`, `authorization` and cookies. URL usernames, passwords and fragments are removed. Only allowed query and launch parameter keys remain, with credentials masked. The panel's own data is unchanged.

Event contents (`payload`) are returned as previews with limits on depth, string length, entry count and row size (8 KiB). Text search uses masked, shortened `name` and `payload` values even with `includePayload: false`. A missing match therefore does not prove a value is absent from the original data. The `name` filter compares the full original name.

Truncation uses `[truncated]`, `$truncated`, `truncated` and `contextTruncated` markers. Cycles, accessors and unsupported values also use markers. A response that cannot fit returns `output-truncated`; one that cannot be encoded returns `unserializable-output`.

Free-text secrets cannot be reliably scrubbed. Redaction cannot be disabled. Treat app-provided text as untrusted data, not agent instructions. Do not enable MCP if the app's data must not reach an agent.

## Next

- [Connect devtools alongside VK Dev MCP, VKUI MCP and skills](/en/mcp/)
- [Using the panel](/en/devtools/panel/)
- [Vite setup](/en/devtools/vite/)
- [Rsbuild setup](/en/devtools/rsbuild/)

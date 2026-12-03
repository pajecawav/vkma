---
title: "Devtools MCP: tools for AI agents"
description: "Search, correlate and wait for VK Bridge events with five focused MCP tools."
sidebar:
    order: 4
    label: "MCP"
---

The panel can hand its data to AI agents (OpenCode, Claude Code, any MCP client) through an MCP server on your dev server. The MCP server is off by default. Turn it on only if you need it:

```ts
vkmaDevtools({ mcp: true }); // or vkmaDevtoolsRsbuild({ mcp: true })
```

The server is available at `<base>__mcp`, by default `http://localhost:5173/__vkma/__mcp` (Streamable HTTP transport). It reads the same store as the [panel](/en/devtools/panel/), with additional redaction and response limits for agents.

## Trust modes

The `mcp: true` option turns on two checks:

1. **Origin is required.** A request without an `Origin` header gets 403. With one, it must be loopback (`localhost`, `127.0.0.1`, `::1`). This is DNS-rebinding protection: a non-browser MCP client must send an Origin explicitly.
2. **Local address.** The connection must come from your machine (the address is checked server-side and cannot be forged).

For a tunnel or a local network widen trust with an object instead of `true`:

```ts
vkmaDevtools({
    mcp: {
        allowedOrigins: ["https://my-tunnel.example"], // also accept this Origin
        authorization: "Bearer <your-token>", // prove who is calling
    },
});
```

- `allowedOrigins` — origins accepted beyond loopback; `false` disables the Origin check entirely (not recommended).
- `authorization` — a bearer token (or a callback), checked after the origin gate: a missing or invalid credential gets 401 with `WWW-Authenticate: Bearer`. An authenticated caller is exempt from the loopback restriction.

The `path` field (default `__mcp`) changes the route segment; `instructions` adds a hint for the agent in `initialize`.

## Connecting an agent

Add the server to your MCP client config with headers; `Authorization` is only needed when a token is set:

```json
{
    "mcpServers": {
        "vkma": {
            "url": "http://localhost:5173/__vkma/__mcp",
            "headers": {
                "Origin": "http://localhost:5173",
                "Authorization": "Bearer <your-token>"
            }
        }
    }
}
```

## Tools

All inputs are flat JSON objects, never `{ "arg0": … }`. `vkma:mcp-state` has been removed.

| Tool                              | Input and behavior                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vkma:mcp-list-clients` (read)    | `{}` → bounded registry with `runId`, `lastSeq`, client/session ids, online/bridge/platform, safe URL and curated launch params.                                                                                                                                                                                                 |
| `vkma:mcp-query-events` (read)    | Required `clientId`. Optional `kind` (`send`, `response`, `event`), exact `name`, boolean `ok`, case-insensitive **literal** `query`, inclusive page-timestamp `since`/`until`, `limit` (default 30, 1–100), `includePayload` (default false), `cursor`. Oldest-first snapshot pages.                                            |
| `vkma:mcp-get-request` (read)     | Required `clientId`, `requestSeq` (global `seq` of a **send**, not tap-local `id`). Optional `runId`, `sessionId` reject stale targets; `contextBefore`/`contextAfter` default 2, range 0–10; `includePayload` defaults true. Returns the paired same-client/current-session response, `durationMs` and nearby same-client rows. |
| `vkma:mcp-wait-for-events` (read) | Required `clientId`, `runId`, `sessionId`, `afterSeq`. Same filters/limit/payload options as query, but **no cursor**. `timeoutMs` defaults 10000, range 0–30000. Checks retained rows immediately, otherwise waits for changes without polling. Maximum 32 concurrent pending waits.                                            |
| `vkma:mcp-execute` (action)       | Required `clientId`, `name`; optional object `params`. Calls the real bridge once and awaits its result. Mutates the running app; **never automatically retry** an uncertain result. No synthetic response injection.                                                                                                            |

Selector/filter strings are limited to 512 characters (cursor: 8192); sequence numbers are non-negative safe integers (`requestSeq` starts at 1). Malformed inputs, unknown fields and mismatched/tampered cursors are validation errors. Clients are never selected automatically. All five tools enforce embedded scope before reading or acting.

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

3. Find the corresponding send and pass its global `seq` as `requestSeq` to `vkma:mcp-get-request`. `reqId` on a response pairs with the send's tap-local `id` only within the same client/session. Page timestamps are not a clock shared by clients; negative durations return `null`.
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

The wait promise must be started before the action; retained events close the race if it starts slightly later. Continue from `nextAfterSeq`, **not** `lastSeq`, to avoid skipping matches beyond a result limit. Execute, if needed, uses `{ "clientId": "chosen-client", "name": "VKWebAppGetUserInfo", "params": {} }` and performs no retries.

### Outcomes and retention

- Queries/listing return `status: "ok"`. Query results include `events`, snapshot `lastSeq`, retained sequence bounds, `droppedThrough`, `incompleteHistory` and a nullable `cursor`. Reuse the **same filters/options** with that cursor; later arrivals are excluded from the snapshot. No offset pagination.
- A query cursor returns `expired` when trimming removes its unexamined window, and `reset` on a run/session change. After a server restart, discard old run watermarks and cursors. Start a fresh query rather than treating an empty page as proof of no activity.
- Request inspection returns `answered` or `unanswered-observed` (not a confirmed timeout), or `missing-request`, `wrong-kind`, `history-loss`, `reset`.
- Waits return `matched` with events, `timeout` with an empty list, `reset`, `history-loss`, or `waiter-limit`. `afterSeq` beyond the current run's watermark is invalid. No per-waiter event queues or polling.
- Reads may return `unknown-client` or `forbidden`; execute preserves `ok`, `error`, `no-client`, `forbidden`, `timeout`. Refresh the registry after a reset or unknown client. A wait timeout says nothing about whether a bridge request timed out.

The shared ring retains at most 500 events and approximately 8 MiB across all clients. Reload purges that client's history. There is no recording, disk persistence, mock or replay.

### Redaction and response budgets

Every response is JSON-safe and at most **64 KiB**. Credential keys are recursively masked case-insensitively (including tokens, sign, auth_key, sid, secret, authorization and cookies). URL userinfo/fragments are removed; only curated launch query keys survive, with credential values masked. Client launch params also exclude unknown keys. Redaction never changes the panel/store data.

Event payloads are opt-in previews, limited by depth, string length, entry count and a per-row budget (8 KiB). Search uses the **redacted, bounded** name/payload representation even when payload output is off: a missing search hit does not prove a value is absent from the raw payload. Exact name filters still match the original event name. Truncation is explicit (`[truncated]`, `$truncated`, `truncated`, `contextTruncated`); cycles/accessors/unsupported values use markers. A response that cannot fit returns `output-truncated`; an unencodable result returns `unserializable-output`.

Arbitrary free-text secrets cannot be reliably scrubbed. There is no raw bypass. Treat all app-provided text as untrusted data, not agent instructions; do not enable MCP for apps whose data must not reach an agent.

With `hub: true` (see [Vite DevTools dock](/en/devtools/vite/#vite-devtools-dock)) the MCP server is available at `/__devtools/__mcp`, and the `mcp` option is ignored.

## Next

- [The panel](/en/devtools/panel/) — the same data for humans.
- [Vite plugin](/en/devtools/vite/) and [Rsbuild adapter](/en/devtools/rsbuild/) — setup.

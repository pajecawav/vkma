# Domain glossary — packages/deploy

Terms that carry precise meaning in this package. When naming modules,
functions, or errors, use these words; when a conversation sharpens one
of them, update it here (English only, per AGENTS.md).

## Resolution vs deploy readiness

Two distinct contracts over the same config:

- **Resolution** (`resolveConfig`) — discovery, legacy mapping, env
  aliases, merge order (flag > env > config > default), and config
  sanity that applies to _every_ consumer (test group only in dev).
  Login and `config` use resolution alone.
- **Deploy readiness** (`assertDeployReadiness`) — the operation
  contract for deploy: `appId` present (which app), exactly one of
  `staticPath`/`bundle` (what to ship), and at least one endpoint
  platform (VK ignores tasks without `endpoint_*` params). Enforced at
  the mouth of the deploy flow (`deployResolved`), never during
  resolution. `login` demands `appId` on its own terms — an interactive
  prompt under `--interactive`, otherwise login-specific guidance.

## Retry budget

One operation = one attempt budget (`maxAttempts`, default 3). The
budget covers eligible failures across all layers of one operation. An
explicit recoverable VK error can consume another attempt. A lost or
unreadable reply to a hosting mutation leaves its outcome unknown; the
client cannot assume the mutation failed and replay it.

## Redaction boundary

Diagnostics are safe to forward to telemetry: they contain request
origins and statuses, plus a reconstructed target for known operations.
Only allowlisted fields appear; credentials, opaque paths and raw response
payloads stay out of diagnostics. The
**OAuth approval link** is a user handoff, separate from diagnostics. It
includes the one-time authorization code so the user can approve access.

## Status reports (OSC 7501)

A `report` is one escape sequence; a `record` is what the terminal keeps.
The pure builder (`statusSequence`) turns a `StatusRecord` into the wire
bytes; the CLI's `StatusReporter` owns when one goes out (opt-in `--status`,
TTY-only, no `--json`) and remembers the last
`working` record so a prompt can `resume()`. Aborted runs map to `idle`,
other failures to `error`, success to `done` — records survive process
exit; `working`/`blocked` do not.

## Proxy routing

CLI-only transport concern: one effective HTTP(S) proxy URL resolved with
the package layering (`--proxy` flag > `HTTP(S)_PROXY` env > `proxy` config
field) and activated through Node's native `http.setGlobalProxyFromEnv`
before the first network call. `NO_PROXY` passes through from the
environment. Credentials embedded in the proxy URL are masked in output and
registered with the redactor. The library treats `config.proxy` as inert
data — its seam for transport control is `fetchImpl`.

## Update-flag triage

`updateProd`/`updateDev` are tri-state through resolution: **set** (config
file, legacy snake_case, or CLI flag), **confirmed** (a TTY answer,
recorded as the `"prompt"` source so it reaches the wire params), or
**unset**. Unset values are a CLI deploy-time concern, not a resolution
one: a TTY run asks, `--yes`/`--dry-run` keep the VK server default
(upstream `noprompt` parity), and any other non-interactive run fails with
`E_UPDATE_FLAG_REQUIRED` — the server default never decides URL switching
silently. The library itself never prompts and treats unset exactly as
upstream did: the param is simply not sent.

## App name lookup

The plan's `name` row is **decoration**: `getAppTitle` (one read-only
`apps.get`) resolves the title with the deploy's own token right before
the plan. Every failure — no token, an unknown app (VK answers an empty
list, not an error), a VK error, a network failure — means "no row", never
a failed or delayed deploy. An abort is the exception: Ctrl+C is a cancel,
not a missing title.

## Related vocabulary

See the architecture review vocabulary (module, interface, depth, seam,
adapter, leverage, locality) in the shared `codebase-design` skill; the
wire-compatibility surface (event codes 200–206, `cli_version=2`,
multipart field `file`) is defined in `src/constants.ts` and recorded in
`AGENTS.md`.

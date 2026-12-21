# @vkma.dev/deploy

[![npm](https://img.shields.io/npm/v/@vkma.dev/deploy.svg)](https://www.npmjs.com/package/@vkma.dev/deploy)

Deploy CLI and library for [VK Mini Apps](https://vk.ru/mini-apps) hosting, a modern drop-in compatible successor to `@vkontakte/vk-miniapps-deploy`.

Docs: https://vkma.dev/deploy

```sh
npx @vkma.dev/deploy        # or: pnpm dlx / yarn dlx / bunx
vkma-deploy                 # deploys using the config in your project
```

**Drop-in compatibility.** Your existing setup keeps working:

- reads `vk-hosting-config.json` (the legacy format) as a fallback
- reads `MINI_APPS_ACCESS_TOKEN`, `MINI_APPS_APP_ID`, `MINI_APPS_ENVIRONMENT`,
  `CI_URLS` env vars (forever, not deprecated)
- reuses the token stored by the official tool, so migrating requires no
  re-login

## Quick start

```sh
npm install -D @vkma.dev/deploy
# or: pnpm add -D / yarn add -D / bun add -D
npx vkma-deploy init          # create vkma-deploy.config.ts (interactive)
npx vkma-deploy login         # one-time browser authorization
npx vkma-deploy --dry-run     # validate config + bundle without uploading
npx vkma-deploy               # deploy
```

`init` refuses to touch an existing config (pointing you at the file to
edit instead), imports values from a legacy `vk-hosting-config.json`
when one sits in the current directory (the token is never copied into
the new file), and prompts only for what is still missing. In CI, pass
the values as flags, e.g.
`npx vkma-deploy init --app-id 42 --endpoints mobile,web`.

When running without a local installation, generate JSON instead. The
result includes `$schema` for editor completion and has no runtime imports:

```sh
npx @vkma.dev/deploy init --format json --app-id 42
```

## Configuration

Discovery walks up from the current directory; at each level the first file
found wins (closest file beats file type). One file is the whole truth, with
no merging between config files.

1. `vkma-deploy.config.{ts,mts,js,mjs,json}` (preferred)
2. `vk-hosting-config.json` (legacy format, snake_case, mapped
   automatically with warnings for anything ignored)

TypeScript configs work with zero extra dependencies (native type stripping,
Node >= 22.18):

```ts
// vkma-deploy.config.ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    appId: 42,
    staticPath: "./build",
    endpoints: { web: "index.html" },
    environment: "both", // "dev" | "production" | "both"
});
```

JSON configs get editor autocomplete via `$schema`:

```jsonc
// vkma-deploy.config.json
{
    "$schema": "https://unpkg.com/@vkma.dev/deploy/schema/vkma-deploy.config.schema.json",
    "appId": 42,
    "staticPath": "./build",
    "endpoints": { "web": "index.html" },
}
```

### Fields

| Field               | Type                                 | Default                     | Notes                                                                                                                    |
| ------------------- | ------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `appId`             | integer                              | none (required)             | Or `VKMA_APP_ID` / `MINI_APPS_APP_ID`                                                                                    |
| `staticPath`        | string                               | none (required w/o bundle)  | Directory to zip, e.g. `"./build"` (legacy: `static_path`)                                                               |
| `bundle`            | string                               | none                        | Prebuilt `.zip`; skips zipping (legacy: `bundleFile`)                                                                    |
| `endpoints`         | `{mobile?, mvk?, web?}`, ≥1 required | none (required)             | Entry files per platform; only configured ones are checked & sent. VK never processes a task with no `endpoint_*` params |
| `environment`       | `"dev"\|"production"\|"both"`        | `"both"`                    | What to deploy (legacy env var values work too)                                                                          |
| `updateProd`        | boolean                              | unset (prompted/required)   | Switch production URLs (independent of `updateDev`)                                                                      |
| `updateDev`         | boolean                              | unset (prompted/required)   | Switch dev URLs                                                                                                          |
| `testGroupName`     | string                               | none                        | Deploy into a named test group (dev only)                                                                                |
| `accessToken`       | string                               | none                        | Prefer env var or `vkma-deploy login` over committing                                                                    |
| `apiHost`           | string                               | `https://api.vk.ru/method/` |                                                                                                                          |
| `oauthHost`         | string                               | `https://oauth.vk.ru/`      |                                                                                                                          |
| `apiVersion`        | string                               | `"5.199"`                   |                                                                                                                          |
| `queueTimeoutSec`   | integer (1–2,147,483)                | `600`                       | Hosting queue deadline in seconds                                                                                        |
| `requestTimeoutSec` | integer (1–2,147,483)                | `60`                        | Deadline in seconds for each VK API phase before entering the queue                                                      |
| `uploadTimeoutSec`  | integer (1–2,147,483)                | `600`                       | Bundle upload deadline in seconds, including retries                                                                     |

Unknown legacy fields and unsupported ones (`proxy_url`, `debug`, `noprompt`)
produce warnings, never silent drops. New-format configs are strict: an
unknown or misspelled field (e.g. `static_path` in a `vkma-deploy.config.*`)
fails validation naming the key instead of silently deploying defaults.
`$schema` is whitelisted in JSON files for editor autocomplete; TS configs
get their types from `defineDeployConfig` and never carry `$schema`.

### Environment variables

| Variable                                          | Purpose                                  |
| ------------------------------------------------- | ---------------------------------------- |
| `VKMA_ACCESS_TOKEN` (or `MINI_APPS_ACCESS_TOKEN`) | Access token                             |
| `VKMA_APP_ID` (or `MINI_APPS_APP_ID`)             | App ID override                          |
| `VKMA_ENVIRONMENT` (or `MINI_APPS_ENVIRONMENT`)   | Target environment                       |
| `VKMA_TEST_GROUP`                                 | Test group override                      |
| `VKMA_TIMEOUT`                                    | Queue timeout (seconds)                  |
| `VKMA_REQUEST_TIMEOUT`                            | Pre-queue VK API phase timeout (seconds) |
| `VKMA_UPLOAD_TIMEOUT`                             | Bundle upload timeout (seconds)          |
| `CI_URLS`                                         | Print raw URL keys (legacy compat)       |
| `NO_COLOR`                                        | Disable colors                           |

Precedence: CLI flags > env vars > config file > defaults.

## CLI reference

```
vkma-deploy [deploy] [flags]     Deploy the app (default command)
vkma-deploy wait <version>       Watch the queue for an existing deployment
vkma-deploy init                 Create vkma-deploy.config.ts (imports
                                 vk-hosting-config.json, prompts on a TTY)
vkma-deploy login                Authorize via browser, store the token
vkma-deploy logout               Remove stored credentials
vkma-deploy config               Print the resolved configuration
vkma-deploy completions <shell>  Print shell completion (bash|zsh|fish)
```

Flags: `--env <dev|production|both>`, `--config <path>`, `--timeout <sec>`,
`--request-timeout <sec>`, `--upload-timeout <sec>`,
`--test-group <name>`, `--allow-custom-hosts`, `--update-prod/--no-update-prod`,
`--update-dev/--no-update-dev`, `--dry-run`, `--interactive`, `--yes/-y`,
`--json`, `--verbose/-v`, `--quiet/-q`, `--no-color`, `--help/-h`,
`--version/-V`. Init-only: `--format <ts|json>` (default `ts`),
`--app-id <id>`, `--static-path <dir>`
(default `./dist`), `--endpoints <mobile,mvk,web>` (default: all three,
each pointing at `index.html`).

Run `vkma-deploy <command> --help` for the flags that command accepts.
Unsupported flags fail before the command runs.

`vkma-deploy config` explains the selected file, absolute build paths,
credential and proxy sources, and the URL-switch policy without contacting
VK. Pass deploy overrides such as `--env` or `--no-update-prod` to inspect
their effect. `config --json` includes the summary in `data.effective`
alongside `data.config` and `data.meta`.

### Recovering after a queue timeout

`--timeout` limits the hosting queue only. `--request-timeout` covers each
pre-queue VK API phase (requesting an upload server and creating the task),
and `--upload-timeout` covers the upload. Each budget includes retries.

If the queue times out after VK accepted the task, the CLI prints the app
ID, version, and a command to watch the existing task, for example:

```sh
vkma-deploy wait 17 --app-id 42 --env dev --timeout 120
```

Run it with the original project and connection settings. `wait` watches
the hosting queue without uploading, creating a task, or submitting a
confirmation code. It can only see events VK still provides; if they are
no longer available, check the version in the VK dashboard before
deploying again. If task creation itself times out, the version is
unknown: VK may already have accepted the request, so check the dashboard
before retrying.

Exit codes: `0` success · `1` config/user error · `2` network/timeout ·
`3` VK API error · `130` aborted (Ctrl+C).

### Interactivity

In a terminal, `--interactive` enables additional questions for values that
are still unset (flag > env > config > prompt). Answers apply to the current
run only. CI, non-TTY runs, and `--json`/`--quiet` never prompt.
Declining the optional test-group
prompt simply deploys without a group; canceling the confirmation-code
prompt (empty answer or Ctrl+C) aborts with exit code `130`, never a fake
success. Note that `--interactive` cannot rescue a config missing
`appId`/`staticPath`, which resolution fails before any prompt with a
configuration error.

VK can send a confirmation code for some deploys (queue event 205).
An interactive run asks for it; in CI
provide it programmatically via the library API. `init` is the other
unconditional case: the wizard asks for missing values and shows the exact
file before writing (non-TTY runs take flags instead and fail fast with a
paste-ready example when `--app-id` is missing).

Before a deploy, the CLI prints a deploy plan and asks `Deploy? (Y/n)`: the
app (its id and name), target environments, URL switching, test group,
bundle, endpoints. The name comes from one read-only `apps.get` made before
the plan; when VK has no title for the app, the lookup fails, or there is
no token yet, the `name` row is simply omitted and the deploy is unaffected.
`Enter` proceeds, `n` cancels with exit code `130` before anything is
uploaded. The prompt is skipped (the plan is still logged) for `--yes`/`-y`,
`--dry-run`, the `CI` environment variable, non-TTY stdin, and
`--json`/`--quiet` modes. `--dry-run` makes no network calls at all, so its
plan carries no name.

Prebuilt bundles must be readable ZIP archives with all configured
endpoints present. File symlinks inside `staticPath` may point to other
files within that directory; links outside it are rejected.

### URL-switch policy (`--update-prod` / `--update-dev`)

Whether the deploy switches production/dev URLs is always explicit. The VK
server default never decides it silently:

- **Set** via `--update-prod`/`--no-update-prod`, `--update-dev`/
  `--no-update-dev`, or `updateProd`/`updateDev` in the config (legacy:
  `update_prod`/`update_dev`). Used as given, no questions asked.
- **Unset on a TTY.** The CLI asks, right before the deploy plan:

    ```
    Update production URLs? (Y/n)
    Update dev URLs? (Y/n)
    Deploy? (Y/n)
    ```

    `Enter` accepts the shown default (yes), `n` pins the flag to "do not
    switch", and declining an update prompt does **not** cancel the deploy;
    only answering `n` to `Deploy?` does (exit `130`). Ctrl+C aborts with
    `130`. Only flags relevant to the target environment are asked
    (`--env dev` never asks about production).

- **Unset in a non-interactive run** (non-TTY stdin, `CI` env var, or
  `--json`/`--quiet`). The deploy fails fast with exit `1` telling you
  exactly which flag to pass. This includes `--yes`: automation must pin
  its URL policy. Migrating from upstream CI configs: add the flags (or
  the config fields) once.
- **Unset with `--yes` or `--dry-run` on a TTY.** The flags stay unset
  and VK's server default applies (the deploy plan says
  `server default`); this mirrors upstream's `noprompt`.

Unlike the upstream CLI, prompted answers never overwrite values that a
flag, env var, or config file already provided, and declining both update
prompts still deploys (the version is uploaded without switching URLs).

### Terminal status (OSC 7501)

On a real terminal the CLI reports what it is doing through
[OSC 7501](https://www.superlogical.com/rex/docs/build/program-status), the
Program Status Protocol, so the terminal itself (Rex, Ghostty, …) can show
progress, blocked prompts, and the final result outside the log:

- `working` while the bundle is zipped and uploaded (with byte progress),
  while the hosting queue is processed, and while VK builds the version
- `blocked` whenever the run waits **on you**: the update-flag and pre-deploy
  prompts, the VK push confirmation (event 203), the confirmation-code prompt
  (event 205), or the browser step of `vkma-deploy login`
- `done` with the deployed version, `error` with the failure message, and
  `idle` when you cancel (Ctrl+C)

Reports are opt-in (`--status`) and emitted only when stdout is a terminal;
`--json` output stays escape-free, and piped/CI runs send nothing. Status
text passes through the same redaction as every printed line, so tokens
never appear in a record.
Library consumers can join in: the pure `statusSequence()` formatter is
exported from the package, the I/O is left to the consumer.

### CI

```yaml
- run: pnpm build
- run: npx vkma-deploy --update-prod --no-update-dev
  env:
      VKMA_ACCESS_TOKEN: ${{ secrets.VK_TOKEN }}
```

Non-interactive runs require an explicit URL-switch policy, see the
"URL-switch policy" section above.
Add `--json` for machine-readable, newline-delimited event records on stdout.

## Library API

```ts
import { deploy, defineDeployConfig, DeployError } from "@vkma.dev/deploy";

// Full flow with automatic config resolution:
const result = await deploy();

// Or pass a config directly (env vars still apply on top):
const result2 = await deploy({
    appId: 42,
    staticPath: "./build",
    endpoints: { web: "index.html" },
});

for (const [key, url] of Object.entries(result.urls.production ?? {})) {
    console.log(key, url);
}
```

`deploy()` accepts `undefined` (discover from cwd), a directory path, or a
config object. Options include `cwd`, `configPath`, `env`, `overrides`,
`dryRun`, `signal` (AbortSignal), `confirmCode` (event-205 provider),
`onEvent` (structured diagnostics with credentials and response bodies omitted), and transport knobs
(`fetchImpl`, `sleep`, `maxAttempts`, `backoffBaseMs`).

For HTTP request events, `url` contains the origin. `--verbose` appends the
optional `target` with the VK API method, OAuth endpoint or queue poll and
selected parameters. Signed upload URLs are shown as origins only.

Custom HTTPS API and OAuth origins require `--allow-custom-hosts` in the CLI.
For library deploys using a custom API origin, pass `allowCustomHosts: true`.
Only enable this for an origin you trust with deploy credentials.

The library never calls `process.exit` and never touches global state; all
failures are `DeployError`s with a `kind` (`config` | `user` | `network` |
`api` | `aborted`) and the matching exit code.

Granular building blocks are exported too: `resolveConfig`,
`deployResolved` (run the flow from an already-resolved config; the CLI
uses it to avoid resolving twice), `loginDeviceFlow`, `zipDirectory`,
`uploadBundle`, `waitForQueue`, `callApi`, `getAppTitle` (the app's name
from VK), `loadCredentials`/`saveCredentials`/
`clearCredentials`, `createRedactor`.

## Credentials

`vkma-deploy login` runs the OAuth device flow (opens the browser, polls
until you approve) and stores the token at
`$XDG_CONFIG_HOME/vkma/deploy/credentials.json` with mode `0600`. The token
is never printed. On first run the store also reads the token saved by the
official tool (`~/.config/configstore/@vkontakte/vk-miniapps-deploy.json`),
so migrating requires no re-login.

With `--json` or `--quiet`, the one-time browser approval link is printed
to stderr so stdout remains usable by automation.

## Proxies

All CLI network traffic (VK API, upload, OAuth) can be routed through an
HTTP(S) proxy. Three sources, first match wins:

1. `--proxy <url>` flag, e.g. `vkma-deploy deploy --proxy http://proxy.corp:8080`
2. the standard `HTTP_PROXY` / `HTTPS_PROXY` environment variables
   (lowercase works too and wins when both are set, matching Node)
3. a `proxy` field in the config file: `{ "proxy": "http://proxy.corp:8080" }`

`NO_PROXY` from the environment is always honored. Both `http://` and
`https://` proxy URLs are accepted (credentials in the URL are masked in
output); socks is not. Requires Node >= 22.21 / 24 (native env-proxy
support); on older runtimes the CLI warns and continues directly.

The proxy is activated by the CLI only. Library consumers inject their own
`fetchImpl` to route traffic.

## Limitations

- Socks proxies are not supported (Node's native env-proxy layer is
  HTTP(S)-only).
- The legacy upstream `proxy_url` config field is not supported. Use the
  `proxy` field or the environment variables above.

## Agent skills

This package ships two [skills for Codex and OpenCode](https://vkma.dev/en/mcp/#vkma-deploy):

- `vkma-deploy` — configure hosting, migrate a legacy config and check a local build.
- `vkma-deploy-ci` — automate releases, select URL updates and resume an existing hosting queue.

Accept the `create-app` skills prompt or pass `--skills`. In an existing
app, run `npm run skills:sync` if available, or use Node.js 22.20+:

```sh
npx skills sync --include '@vkma.dev/deploy' -a codex -a opencode
```

## License

MIT.

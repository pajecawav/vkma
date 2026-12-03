---
title: "vkma-deploy in CI: env vars and proxies"
description: "VKMA_* and MINI_APPS_* variables, the token from a secret, proxies."
sidebar:
    order: 3
    label: "Environment variables and CI"
---

## CI

Store the token in CI secrets and pass it through `VKMA_ACCESS_TOKEN`. Commit the app config. After installing dependencies, validate settings, build and publish:

```yaml
- run: npx vkma-deploy config
- run: npm run build
- run: npx vkma-deploy --update-prod --no-update-dev
  env:
      VKMA_ACCESS_TOKEN: ${{ secrets.VK_TOKEN }}
```

These are example GitHub Actions steps. The commands work in other CI services too, but secret configuration differs.

Set both URL update policies through flags or the `updateProd` and `updateDev` config fields. Otherwise a non-interactive run fails with `E_UPDATE_FLAG_REQUIRED`. `--yes` does not replace these settings.

If VK requests a confirmation code, the CLI fails instead of waiting for input. In that case, publish from a terminal where you can enter the code.

## Environment variables

| Variable                                          | What it sets                     |
| ------------------------------------------------- | -------------------------------- |
| `VKMA_ACCESS_TOKEN` (or `MINI_APPS_ACCESS_TOKEN`) | Access token                     |
| `VKMA_APP_ID` (or `MINI_APPS_APP_ID`)             | App ID                           |
| `VKMA_ENVIRONMENT` (or `MINI_APPS_ENVIRONMENT`)   | Target environment               |
| `VKMA_TEST_GROUP`                                 | Test group name                  |
| `VKMA_TIMEOUT`                                    | Queue deadline, seconds          |
| `CI_URLS`                                         | Print raw URL keys (legacy mode) |
| `NO_COLOR`                                        | Disable colors                   |

The `MINI_APPS_*` names are compatible with the official CLI. Environment values are case-insensitive. Use `dev` or `development`, `prod` or `production`, and `both` or `all`.

CLI flags override environment variables, followed by the [config](/en/deploy/config/) and defaults.

## The token

The CLI looks for a token in this order:

1. Environment variable.
2. The `accessToken` config field.
3. Credentials saved by `vkma-deploy login`.
4. A token saved by the official `@vkontakte/vk-miniapps-deploy`.

Tokens are masked in logs and errors. Do not store them in a committed config.

## Validation and diagnostics

| Command or flag      | Purpose                                                     |
| -------------------- | ----------------------------------------------------------- |
| `vkma-deploy config` | Check resolved settings                                     |
| `--dry-run`          | Validate the config and create an archive without uploading |
| `--verbose`          | Inspect HTTP requests with secrets masked                   |
| `--json`             | Receive NDJSON events on stdout, with text logs on stderr   |

## Proxies

All CLI traffic (VK API, archive upload, OAuth) can be routed through an HTTP(S) proxy. Three sources, first match wins:

1. the `--proxy http://proxy.corp:8080` flag;
2. the `HTTP_PROXY` / `HTTPS_PROXY` environment variables (lowercase variants work too and win when both are set, matching Node);
3. the `proxy` field in the [config](/en/deploy/config/).

Use Node.js 22.21 or later in the 22 branch, or Node.js 24 or later. Older versions may warn and send requests directly.

HTTP(S) proxies and `NO_PROXY` exclusions are supported. SOCKS is not. Credentials in URLs are hidden in output. Proxy settings apply to the CLI. When using the package as a library, supply your own `fetchImpl`.

## Next

- [CLI commands and flags](/en/deploy/cli/)
- [Configuration](/en/deploy/config/)

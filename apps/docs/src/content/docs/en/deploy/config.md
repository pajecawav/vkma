---
title: "vkma-deploy configuration: fields and file discovery"
description: "vkma-deploy.config.ts fields and how the CLI finds the config file."
sidebar:
    order: 2
    label: "Configuration"
---

## File discovery

The CLI checks the current directory, then its parents. It uses the first config it finds and does not merge multiple files. Within one directory, the new format takes precedence over the legacy format:

1. `vkma-deploy.config.{ts,mts,js,mjs,json}` (preferred)
2. `vk-hosting-config.json` (legacy format, [below](#legacy-vk-hosting-configjson))

`--config <path>` points at an explicit file, skipping discovery (the `init` command does not support it).

A TypeScript config requires Node.js 22.18 or later:

```ts
// vkma-deploy.config.ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    appId: 42,
    staticPath: "./build",
    endpoints: { mobile: "index.html", web: "index.html" },
    environment: "both",
});
```

JSON configs get editor autocomplete via `$schema`:

```jsonc
{
    "$schema": "https://unpkg.com/@vkma.dev/deploy/schema/vkma-deploy.config.schema.json",
    "appId": 42,
    "staticPath": "./build",
    "endpoints": { "mobile": "index.html", "web": "index.html" },
}
```

## Fields

| Field             | Type                                    | Default                                       | What it does                                                                       |
| ----------------- | --------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------- |
| `appId`           | integer >= 1                            | — (required)                                  | Mini app ID; or `VKMA_APP_ID` / `MINI_APPS_APP_ID`                                 |
| `staticPath`      | string                                  | — (without `bundle`)                          | Build directory that gets zipped and uploaded, e.g. `"./build"`                    |
| `bundle`          | string                                  | —                                             | A prebuilt `.zip`; skips zipping, mutually exclusive with `staticPath`             |
| `endpoints`       | `{ mobile?, mvk?, web? }`, at least one | — (required)                                  | Entry files per platform; only configured ones are checked and sent                |
| `environment`     | `"dev"` \| `"production"` \| `"both"`   | `"both"`                                      | Target environment                                                                 |
| `updateProd`      | boolean                                 | — (see [the CLI](/en/deploy/cli/#url-policy)) | Switch production URLs; independent of `updateDev`                                 |
| `updateDev`       | boolean                                 | —                                             | Switch dev URLs; same unset rules                                                  |
| `testGroupName`   | string                                  | —                                             | Deploy into a named test group (dev only)                                          |
| `accessToken`     | string                                  | —                                             | Token; prefer an env var or `vkma-deploy login` over committing                    |
| `proxy`           | string (`http(s)://…`)                  | —                                             | HTTP(S) proxy for all CLI traffic; details in [Env and CI](/en/deploy/env-and-ci/) |
| `apiHost`         | string                                  | `"https://api.vk.ru/method/"`                 | VK API base URL                                                                    |
| `oauthHost`       | string                                  | `"https://oauth.vk.ru/"`                      | OAuth base URL                                                                     |
| `apiVersion`      | string                                  | `"5.199"`                                     | VK API version                                                                     |
| `oauthClientId`   | integer                                 | `6670517`                                     | OAuth client for the device flow                                                   |
| `queueTimeoutSec` | integer                                 | `600`                                         | Hosting queue deadline, seconds                                                    |

Set at least one platform in `endpoints`. Entry files must exist in the build directory, or the CLI stops publication.

## Validation

Unknown fields cause an error. For example, the new config uses `staticPath`, not `static_path`. Use `defineDeployConfig` for TypeScript suggestions or add `$schema` in JSON.

## Legacy vk-hosting-config.json

The CLI reads the legacy file without manual migration. Unsupported fields produce warnings:

| Legacy field      | Maps to         | Note                                   |
| ----------------- | --------------- | -------------------------------------- |
| `app_id`          | `appId`         |                                        |
| `static_path`     | `staticPath`    |                                        |
| `endpoints`       | `endpoints`     |                                        |
| `access_token`    | `accessToken`   |                                        |
| `bundleFile`      | `bundle`        |                                        |
| `update_prod`     | `updateProd`    | `0`/`1`/boolean                        |
| `update_dev`      | `updateDev`     |                                        |
| `test_group_name` | `testGroupName` |                                        |
| `api_host`        | `apiHost`       |                                        |
| `oauth_host`      | `oauthHost`     |                                        |
| `noprompt`        | —               | Ignored; the equivalent is `--yes`     |
| `debug`           | —               | Ignored; the equivalent is `--verbose` |
| `proxy_url`       | —               | Unsupported; use `proxy`               |
| `expires_in`      | —               | Ignored                                |

## Precedence and inspection

CLI flags override environment variables, followed by the config and defaults.

Check the resolved settings before publishing:

```sh
npx vkma-deploy config
```

The command shows the source of each value and any warnings. The token stays hidden.

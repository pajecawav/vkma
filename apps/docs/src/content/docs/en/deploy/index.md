---
title: "Deploy VK Mini Apps to VK static hosting"
description: "Build and publish a VK Mini App with vkma-deploy, verify the hosted URL inside VK, and migrate from vk-miniapps-deploy."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/deploy` is a deploy CLI and library for [VK Mini Apps](https://vk.ru/mini-apps) hosting.

## Quick start

You need Node.js 22.18 or later and an existing VK mini app.

```sh
npm install -D @vkma.dev/deploy
# or: pnpm add -D / yarn add -D / bun add -D
npx vkma-deploy init
npx vkma-deploy login
```

`init` asks for the app ID and creates `vkma-deploy.config.ts`. `login` opens a browser for authorization and stores the token locally. Do not commit the token.

Build the app, check the archive and publish it:

```sh
npm run build
npx vkma-deploy --dry-run
npx vkma-deploy
```

The CLI publishes a finished build. It does not build the app. `--dry-run` validates the config and creates an archive without uploading it. Before publishing, the CLI shows a plan and asks whether to update the app URLs to the new version.

After uploading, verify that the new build URL appears under [Settings → Placement](https://dev.vk.ru/ru/mini-apps/settings/general/placement) for the intended platform and environment. To check a development build, open the mini app link from the dashboard as an administrator. If the development settings still point to a tunnel, VK will open that tunnel instead of the hosted build.

## Configuration

For a Vite project that builds to `dist/`:

```ts
// vkma-deploy.config.ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    appId: 42,
    staticPath: "./dist",
    endpoints: {
        mobile: "index.html",
        mvk: "index.html",
        web: "index.html",
    },
    environment: "both",
});
```

Replace `42` with your app ID. `endpoints` sets the entry file for each platform. Keep only the platforms you need, with at least one entry.

`environment: "both"` publishes to dev and production. Use `"dev"` or `"production"` to target one environment.

See [Configuration](/en/deploy/config/) for all fields, the JSON format and config file discovery.

## Moving from the official CLI

If you used [the official `@vkontakte/vk-miniapps-deploy`](https://github.com/VKCOM/vk-miniapps-deploy), you can start without migrating settings. The CLI reads `vk-hosting-config.json`, the `MINI_APPS_*` variables and the token stored by the official package.

`init` imports settings from the legacy file in the current directory without copying the token. It does not overwrite an existing new-format config.

## Deploying in CI

Pass the token through `VKMA_ACCESS_TOKEN` and explicitly choose which URLs to update:

```sh
npx vkma-deploy --update-prod --no-update-dev
```

A non-interactive run fails if URL update settings are missing. See [Env and CI](/en/deploy/env-and-ci/) for a CI example.

## Next

- [CLI commands and flags](/en/deploy/cli/)
- [Configuration and the legacy format](/en/deploy/config/)
- [Environment variables, CI and proxies](/en/deploy/env-and-ci/)

## Links

- [npm: @vkma.dev/deploy](https://www.npmjs.com/package/@vkma.dev/deploy)

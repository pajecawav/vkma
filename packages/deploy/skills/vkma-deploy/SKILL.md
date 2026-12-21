---
name: vkma-deploy
description: Set up or troubleshoot VK static hosting with @vkma.dev/deploy, migrate vk-hosting-config.json, authorize locally, check a build without uploading, or publish a VK Mini App or game from a terminal.
---

# Deploy a local build

Work from the app directory. Identify the app ID, build command, target
platforms and whether the task calls for a local check or a real upload.
For unattended releases and queue recovery, use `vkma-deploy-ci`.

## Find or create the config

Use the project's installed CLI (examples use npm). Run `npx vkma-deploy config`
to check the selected file and value sources. Discovery walks up from the
working directory. The nearest file wins; configs never merge.

- **Starter:** replace `appId: 0` in `vkma-deploy.config.ts` with the ID from
  the VK dashboard. Keep `staticPath` aligned with the actual build output.
- **New app:** with no config, substitute the real ID and platforms below.
  `mobile` is the VK mobile app, `mvk` the mobile site and `web` the desktop site.

```sh
npx vkma-deploy init --app-id 42 --static-path ./dist --endpoints mobile,mvk,web
```

- **Migration:** the CLI can read `vk-hosting-config.json` directly. To convert
  it, run `npx vkma-deploy init` beside it. Compare `config` before and after:
  the new file takes precedence in that directory. Check warnings, endpoints,
  test group and URL switches. `init` omits the token. Check for an existing
  stored credential before running `npx vkma-deploy login` in a terminal.

## Verify offline

For a dev build that should replace the development URL:

```sh
npm run build
npx vkma-deploy config --env dev --update-dev --no-update-prod
npx vkma-deploy --dry-run --env dev --update-dev --no-update-prod
```

Check the app ID, resolved directory and archive size. Each configured
endpoint names an entry file inside the build, usually `index.html`, not
`dist/index.html`. For a prebuilt zip, use `bundle` instead of `staticPath`
and check the paths inside the archive. A dry run ends before upload.

## Publish and check the result

For a requested deployment, use the verified command without `--dry-run`.
`--env` selects the target; the update flags decide whether VK switches
the app's addresses. Use `--no-update-dev` to keep a development tunnel.
For a production-only release use `--env production --update-prod --no-update-dev`.

Compare the returned URLs with Placement for each target platform. Open
the app through VK and check a build-specific change and the loaded assets.
If the hosted page is current but VK opens an older build, check the active
development URL and account before uploading again.

## References

- [VK static hosting](https://dev.vk.ru/ru/development/hosting/overview) — platform workflow and hosting requirements.
- Placement for [mini apps](https://dev.vk.ru/ru/mini-apps/settings/general/placement) and [games](https://dev.vk.ru/ru/games/settings/general/placement) — verify which URL each client opens.
- [Config and legacy fields](https://vkma.dev/en/deploy/config.md) and [CLI](https://vkma.dev/en/deploy/cli.md) — check the installed tool's options against `--help`.

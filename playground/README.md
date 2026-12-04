# VKMA Playground

The monorepo's shared manual test app. It consumes the local workspace packages
through their normal exports. No `pnpm link` or separate consumer project is
needed. Use **«Списки»**, the VKUI task-list app, to generate navigation and
Bridge traffic.

## Run from the repository root

```sh
git submodule update --init --recursive  # if the clone did not include submodules
pnpm install
pnpm playground
```

`pnpm playground` builds the playground's workspace dependencies, then starts
Vite. Open the local URL it prints. To try the app from a phone, run
`pnpm playground:tunnel` instead. It uses the workspace `@vkma.dev/tunnel`
plugin and prints a public HTTPS URL and QR code. The regular launch is local.

Once the dependencies are built, run any of the alternate devtools modes from
the root with `pnpm --filter @vkma.dev/playground dev:fab`, `dev:hub` or
`dev:mcp` in place of `dev`. For the disposable Rsbuild adapter stand, run
`pnpm --filter @vkma.dev/devtools playground:rsbuild`.

## What to try

| Package                   | Scenario                                                                                                                                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `router`                  | Open «Поездка в Карелию», switch the task filter, and edit a task. Open «Участники и ссылка» → «Поделиться демо-списком», then press browser Back. «Профиль» → «О приложении» links to the cold deep-link, redirect, and 404 scenarios. |
| `bridge`, `bridge-schema` | Share a seeded list, select friends, or change a setting to send typed Bridge requests. Use the host lab to simulate an error or denial.                                                                                                |
| `vkui-bridge`             | In the host lab, switch appearance, insets or adaptivity and observe the VKUI shell.                                                                                                                                                    |
| `api-schema`              | Open «Профиль» in fake-host mode. Its data comes from a `users.get` fixture validated with the generated Valibot schema.                                                                                                                |
| `devtools`                | Open the floating button or the printed `/__vkma/` URL. Use the code from the terminal if prompted, then inspect the Bridge traffic.                                                                                                    |
| `tunnel`                  | Run `pnpm playground:tunnel` and open the printed HTTPS URL on another device.                                                                                                                                                          |
| `deploy`                  | Run the dry run below to validate and zip the local build without credentials or an upload.                                                                                                                                             |

Standalone browsers get a fake VK host; a real signed VK iframe launch is
detected automatically. Force a mode with `?vkma_host=fake|real` before the `#`
or with `VITE_VKMA_HOST=fake|real`. Open `#/?debug=1` to enable the host lab,
which also controls latency, storage and host-initiated navigation. Open
`#/?debug=0` to disable it.

Lists, tasks and invitation answers persist locally on the current device.
Demo-list links open the original fixture on another device; edits and custom
lists are local. Appearance preferences and the default list filter use
`VKWebAppStorage`; the fake host persists them locally.

## Work on one package

For example, after the first playground launch:

```sh
pnpm --filter @vkma.dev/router test
pnpm --filter @vkma.dev/router build
pnpm --filter @vkma.dev/playground dev
```

Substitute the package you're editing. Restart the playground dev server after
rebuilding a package to load its new `dist` exports. To type-check and bundle the
playground itself, run `pnpm --filter @vkma.dev/playground build`.
The scaffold CLI is tested separately with
`pnpm --filter @vkma.dev/create-app test`.

## Deploy

To check deploy locally with a sample app ID:

```sh
pnpm --filter @vkma.dev/playground build
VKMA_APP_ID=123 pnpm --filter @vkma.dev/playground run deploy --dry-run
```

For a real deployment, replace `123` with your app ID:

```sh
pnpm --filter @vkma.dev/playground exec vkma-deploy login
VKMA_APP_ID=123 pnpm --filter @vkma.dev/playground run deploy
```

Create the mini app at <https://dev.vk.com/admin/apps-list> first. See the
`@vkma.dev/deploy` README for the full CLI reference.

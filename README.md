# vkma

Monorepo toolchain for VK Mini Apps.

## Packages

| Package                                               | Description                                             |
| ----------------------------------------------------- | ------------------------------------------------------- |
| [`@vkma.dev/create-app`](./packages/create-app)       | Scaffold a VK Mini App (base, VKUI, router presets)     |
| [`@vkma.dev/bridge`](./packages/bridge)               | Independent VK Bridge for VK Mini Apps                  |
| [`@vkma.dev/deploy`](./packages/deploy)               | Deploy CLI & library for VK Mini Apps hosting           |
| [`@vkma.dev/devtools`](./packages/devtools)           | Devtools panel on your own dev server                   |
| [`@vkma.dev/router`](./packages/router)               | TanStack-based router for VK Mini Apps (pre-release)    |
| [`@vkma.dev/tunnel`](./packages/tunnel)               | Public HTTPS tunnels for local dev servers (CLI, Vite)  |
| [`@vkma.dev/vkui-bridge`](./packages/vkui-bridge)     | React glue between @vkma.dev/bridge and VKUI            |
| [`@vkma.dev/bridge-schema`](./packages/bridge-schema) | JSON Schema catalogue of VK Bridge events + TS types    |
| [`@vkma.dev/api-schema`](./packages/api-schema)       | Generated TS types + zod/valibot schemas for the VK API |

## Apps (private)

| App                                                         | Description                                     |
| ----------------------------------------------------------- | ----------------------------------------------- |
| [`@vkma.dev/devtools-extension`](./apps/devtools-extension) | Browser extension: the panel on arbitrary pages |
| [`@vkma.dev/inspect`](./apps/inspect)                       | Remote inspector over WebRTC (phone, prod)      |
| [`@vkma.dev/docs`](./apps/docs)                             | The vkma.dev docs site (Starlight on Astro)     |
| [`@vkma.dev/playground`](./playground)                      | Shared workspace app for trying the packages    |

## Development

To try the workspace packages together, use the Node version in `.node-version`:

```sh
git clone --recurse-submodules https://github.com/pajecawav/vkma.git
cd vkma
pnpm install
pnpm playground
```

Open the local URL printed by the server. No VK account or manual package linking
is needed for the local demo. `pnpm playground:tunnel` also starts a public HTTPS
tunnel for trying the app on another device. See [the playground guide](./playground)
for what to try and how to rebuild or test a single package.

For repository-wide checks:

```sh
pnpm build
pnpm lint
pnpm test
```

To review the next release without changing versions or changelogs:

```sh
pnpm changeset:status   # Planned versions and the changeset files behind them
pnpm changeset:preview  # Version changes and release notes grouped by package
```

See [container image builds](./deploy/static/README.md) for the documentation, Inspect, and signaling server.

## License

MIT.

---
title: "Creating a project for VK Mini Apps or VK Games"
description: "A project generator for VK Mini Apps and HTML5 games: Vite, bridge, devtools and deploy in one command."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/create-app` creates a TypeScript and Vite project with the bridge and devtools connected. You need Node.js 22.18 or later.

If this is your first mini app, follow the [guide from registration to opening your app inside VK](/en/create-vk-mini-app/).

```sh
npm create @vkma.dev/app my-app
# or: pnpm create @vkma.dev/app my-app · yarn create @vkma.dev/app my-app
# bun: bunx @vkma.dev/create-app my-app
```

Choose a preset in the terminal and confirm dependency installation. Then start the app:

```sh
cd my-app
npm run dev
```

If you chose another package manager, use its run command, such as `pnpm dev`.

## Presets

| Preset             | Stack                                                                         |
| ------------------ | ----------------------------------------------------------------------------- |
| `base`             | React + Vite + `@vkma.dev/bridge`, devtools panel, deploy, no UI kit          |
| `vkui`             | `base` + VKUI 8, Epic/Tabbar navigation on local state                        |
| `router` (default) | `base` + `@vkma.dev/router` + VKUI, URL-driven views, panels, modals, popouts |
| `game`             | Vanilla TypeScript clicker with a timer, pause and VK Storage personal best   |

See [Presets](/en/create-app/presets/) for help choosing one. For a scripted run, specify `--preset`, as shown in the [CLI reference](/en/create-app/cli/).

## After creating the project

- Open `/__vkma/` on the dev server to inspect bridge requests in the [devtools panel](/en/devtools/panel/).
- To test on a phone, enable the [tunnel](/en/create-app/structure/#viteconfigts). It is off by default.
- Before [publishing](/en/deploy/), replace `appId: 0` in `vkma-deploy.config.ts` with your app ID and build the project.

The `vkui` and `router` presets already connect the [VKUI provider](/en/vkui-bridge/) to the host's theme, insets and adaptivity.

## Next

- [Choosing a preset](/en/create-app/presets/)
- [CLI flags and CI runs](/en/create-app/cli/)
- [Project files and scripts](/en/create-app/structure/)
- [VK Dev MCP, VKUI MCP and skills for AI agents](/en/mcp/)

## Links

- [npm: @vkma.dev/create-app](https://www.npmjs.com/package/@vkma.dev/create-app)

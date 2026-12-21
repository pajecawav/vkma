---
title: "Build VK Mini Apps and HTML5 games for VK"
description: "Create a mini app or game for VK, connect VK Bridge, test on a phone and publish your project on VK Mini Apps or VK Games."
---

For a mini app, start with a React and Vite template. For VK Games, bring an existing browser game or use the [TypeScript clicker starter](/en/create-app/presets/#game). In both cases, [devtools](/en/devtools/) show the VK Bridge requests your project sent and the responses from VK.

- [Build a VK Mini App with React and Vite](/en/create-vk-mini-app/)
- [Build and publish an HTML5 game on VK Games](/en/publish-vk-html5-game/)
- [Set up MCP and skills for VK Mini Apps and games](/en/mcp/)

## Quick start

```sh
npm create @vkma.dev/app my-app
```

Choose a preset in the terminal and confirm dependency installation. The generator also offers to initialize Git. When running without an interactive terminal, pass the options explicitly:

```sh
npm create @vkma.dev/app my-app -- --preset router
```

| Preset             | Stack                                                                         |
| ------------------ | ----------------------------------------------------------------------------- |
| `base`             | React + Vite + `@vkma.dev/bridge`, devtools panel, deploy, no UI kit          |
| `vkui`             | `base` + VKUI 8, Epic/Tabbar navigation on local state                        |
| `router` (default) | `base` + `@vkma.dev/router` + VKUI, URL-driven views, panels, modals, popouts |
| `game`             | Vanilla TypeScript clicker with a timer, pause and VK Storage personal best   |

Then:

```sh
cd my-app
npm run dev
```

Open the app using the URL from the terminal. The `/__vkma/` panel on the same server shows VK Bridge requests and host responses when you open the app inside VK.

## Packages

| Package                               | What it does                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [`create-app`](/en/create-app/)       | project generator: a Vite app in one command                                                                  |
| [`bridge`](/en/bridge/)               | independent VK Bridge: `send`/`subscribe`, timeouts, an observability tap                                     |
| [`router`](/en/router/)               | a router on TanStack Router: views, panels, modals and popouts as URLs                                        |
| [`devtools`](/en/devtools/)           | the `/__vkma/` panel on your dev server, the browser extension and the inspector: event log, execute, clients |
| [`deploy`](/en/deploy/)               | static hosting deploy for VK Mini Apps                                                                        |
| [`tunnel`](/en/tunnel/)               | public HTTPS tunnels to your dev server, a stable opentunnel URL or Cloudflare Tunnel                         |
| [`vkui-bridge`](/en/vkui-bridge/)     | a React provider: host theme, insets and adaptivity wired into VKUI                                           |
| [`bridge-schema`](/en/bridge-schema/) | the VK Bridge event catalogue as data + TypeScript types                                                      |
| [`api-schema`](/en/api-schema/)       | types and zod/valibot schemas for the whole VK API                                                            |

## Manual install

In an existing project, start with the bridge:

```sh
npm install @vkma.dev/bridge
# or: pnpm add / yarn add / bun add
```

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");
```

Then connect [devtools](/en/devtools/) to inspect requests in the panel. Use a [tunnel](/en/tunnel/) to open the local app on your phone. To publish a finished build to VK hosting, set up [deploy](/en/deploy/).

---
title: "Debugging VK Bridge in VK Mini Apps and games"
description: "Check HTML5 game or mini app startup and inspect VK Bridge responses on desktop and mobile with the Vite plugin, browser extension or inspector."
sidebar:
    order: 0
    label: "Overview"
---

The devtools panel shows VK Bridge requests, responses and host events. Use it to inspect launch parameters and call bridge methods without changing the app code.

![The timeline shows a successful host response expanded under VKWebAppInit.](/screenshots/en/timeline.webp "Timeline")
![VKWebAppStorageGet on Android returned the saved high score.](/screenshots/en/execute.webp "Execute")
![A phone and a browser are connected. The phone’s card shows its launch parameters.](/screenshots/en/clients.webp "Clients")

## Choose a connection method

| Where you debug the app                              | What to use                                  |
| ---------------------------------------------------- | -------------------------------------------- |
| Local Vite project                                   | [Vite plugin](/en/devtools/vite/)            |
| Local Rsbuild project                                | [Rsbuild adapter](/en/devtools/rsbuild/)     |
| Game or mini app on VK in Chrome or Firefox          | [Browser extension](/en/devtools/extension/) |
| Game or mini app on a phone or without the extension | [Inspector](/en/devtools/inspector/)         |

The extension and inspector do not need a dev server. The inspector requires running a snippet on the app page.

## Quick start with Vite

```sh
npm install -D @vkma.dev/devtools @vkma.dev/bridge devframe @devframes/vite
# or: pnpm add -D / yarn add -D / bun add -D
```

Add `vkmaDevtools()` to the plugin list in your existing config:

```ts
// vite.config.ts
import { vkmaDevtools } from "@vkma.dev/devtools";

export default {
    plugins: [vkmaDevtools()],
};
```

Start the dev server. Open `/__vkma/` using the URL printed in the terminal, or click the floating button on the app page. On the first connection, approve the browser with the one-time code from the terminal.

If the app uses `@vkontakte/vk-bridge`, the plugin replaces it with `@vkma.dev/bridge` during development only. No app code changes are needed. If you already import `@vkma.dev/bridge`, set `vkmaDevtools({ alias: false })`.

## Panel sections

| Section  | Purpose                                                             |
| -------- | ------------------------------------------------------------------- |
| Timeline | Find a request, inspect its response and duration, copy data        |
| Execute  | Call a bridge method on a selected page and get the result          |
| Clients  | Select a connected page, inspect its platform and launch parameters |

The floating-button panel shows only the current page. A separate `/__vkma/` tab shows all connected pages. See [Panel](/en/devtools/panel/) for filters and history.

Enable [MCP](/en/devtools/mcp/) to access the data from an AI agent. It is off by default.

## Next

- [Devtools skills for Codex and OpenCode](/en/mcp/#vkma-devtools)
- [Configuring the Vite plugin](/en/devtools/vite/)
- [Configuring the Rsbuild adapter](/en/devtools/rsbuild/)
- [Using the panel](/en/devtools/panel/)
- [Connecting an AI agent through MCP](/en/devtools/mcp/)
- [Installing the Chrome and Firefox extension](/en/devtools/extension/)
- [Connecting a page to the inspector](/en/devtools/inspector/)

## Links

- [npm: @vkma.dev/devtools](https://www.npmjs.com/package/@vkma.dev/devtools)

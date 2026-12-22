---
title: "create-app structure: the generated app"
description: "What the project generator generates: the file tree, scripts, devtools and deploy configs."
sidebar:
    order: 3
    label: "Structure"
---

The `router` preset has this file structure:

```
my-app/
├── index.html              # entry: <div id="root">, lang="ru"
├── package.json            # name from the directory, scripts, caret ranges
├── tsconfig.json           # strict, moduleResolution: bundler, noEmit
├── vite.config.ts          # react() + vkmaDevtools() + vkmaTunnel()
├── vkma-deploy.config.ts   # appId, staticPath, endpoints
├── .gitignore
├── .mcp.json               # documentation servers if MCP is selected
├── .agents/skills/         # local links to enabled skills
├── skills-lock.json        # sources and versions after syncing
├── AGENTS.md               # instructions for AI agents
├── README.md               # how to run and deploy
└── src/
    ├── main.tsx            # VKWebAppInit + providers + router
    ├── app.tsx             # createApp: views, modals, popouts
    ├── shell.tsx           # Epic + Tabbar, story from the router
    ├── overlays.tsx        # global modal and popout
    ├── data.ts             # demo feed content
    └── panels/
        ├── feed/           # feed.panel.ts (hub) + feed.ui.tsx + post.ui.tsx
        ├── more/           # more.panel.ts + more.ui.tsx + notifications.ui.tsx
        └── profile/        # profile.panel.ts + profile.ui.tsx + settings.ui.tsx
```

In `base`, the interface is in `src/App.tsx` and styles are in `src/App.css`. In `vkui`, shared navigation is in `src/App.tsx` and screens are in `src/views/`.

In the [`game` preset](/en/create-app/presets/#game), `index.html` holds the markup, `src/main.ts` initializes the bridge and runs the game, and `src/storage.ts` reads and saves the personal best. Its `vite.config.ts` omits `react()` and sets `base: "./"` so you can host the build in a subdirectory.

## Scripts

| Script        | What it does                                                   |
| ------------- | -------------------------------------------------------------- |
| `dev`         | Start the dev server with the `/__vkma/` panel                 |
| `build`       | Check types and build the app into `dist/`                     |
| `preview`     | Serve the finished build locally                               |
| `skills:sync` | Link skills from `@vkma.dev/*` packages for Codex and OpenCode |
| `deploy`      | Publish `dist/` to VK Mini Apps hosting                        |
| `tunnel`      | Create a public HTTPS address for local port 5173              |

Run scripts with `npm run <name>` or your package manager. Type errors stop the build. The `deploy` script does not run `build`, so run `npm run build` before publishing.

## vite.config.ts

```ts
import react from "@vitejs/plugin-react";
import { vkmaDevtools } from "@vkma.dev/devtools";
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [react(), vkmaDevtools({ mcp: false }), vkmaTunnel({ enabled: false })],
});
```

The [devtools](/en/devtools/) panel is already enabled. To open the app on a phone, choose one way to start a [tunnel](/en/tunnel/):

- Change `enabled: false` to `enabled: true`. The tunnel starts with Vite.
- Leave the plugin disabled and run `npm run tunnel` in a second terminal. The dev server must be running on port 5173.

Do not run both options at once with the same profile.

## vkma-deploy.config.ts

```ts
import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
    // Create an app at dev.vk.com/admin/apps-list and put its id here.
    appId: 0,
    staticPath: "./dist",
    endpoints: {
        mobile: "index.html",
        mvk: "index.html",
        web: "index.html",
    },
    environment: "both",
});
```

Replace `appId: 0` with your mini app or game ID. Run `npx vkma-deploy login` once, then publish with `npm run build` and `npm run deploy`. See [deploy](/en/deploy/) for environment and URL update settings.

## main.tsx

This file sends `VKWebAppInit` and mounts the root React component. VKUI presets also connect [`VKBridgeConfigProvider`](/en/vkui-bridge/) here. The `router` preset sets up navigation synchronization with the host.

## package.json

The project uses ES modules and requires Node.js 22.18 or later. Dependencies use `^` version ranges. Commit the lockfile so the team and CI install the same versions.

What each preset generates is covered in [presets](/en/create-app/presets/), and controlling the generation in the [CLI](/en/create-app/cli/).

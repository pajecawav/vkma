# @vkma.dev/router

[![npm](https://img.shields.io/npm/v/@vkma.dev/router.svg)](https://www.npmjs.com/package/@vkma.dev/router)
[![minzip](https://img.shields.io/bundlephobia/minzip/@vkma.dev/router.svg)](https://bundlephobia.com/package/@vkma.dev/router)

A VK Mini Apps router on top of [TanStack Router](https://tanstack.com/router). Views, panels, modals and popouts are URL-driven and rendered by [`@vkontakte/vkui`](https://github.com/VKCOM/VKUI) hosts, with typed handles instead of string ids, VK history and host sync (`VKWebAppSetLocation`, `VKWebAppChangeFragment`), and native swipe-back management. Feature parity with `@vkontakte/vk-mini-apps-router`, not API parity. The [migration guide](https://github.com/pajecawav/vkma/tree/master/packages/router/docs/migration-from-vk-mini-apps-router.md) maps the old API to the new one.

Docs: https://vkma.dev/router

## Install

```sh
npm install @vkma.dev/router @tanstack/react-router
# or: pnpm add / yarn add / bun add
# peers: @tanstack/react-router ^1.170, @vkontakte/vkui ^8 (optional), react ^18 | ^19
```

## Agent skills

The package ships five skills matched to the installed router version:

- `vkma-router` — setup, integration layers, tabs and custom shells.
- `vkma-router-panels` — typed links, loaders, search and transitions.
- `vkma-router-overlays` — modal routes, nested sheets and popouts.
- `vkma-router-history` — deep links, Bridge sync, Back and swipe gestures.
- `vkma-router-migration` — switching from `@vkontakte/vk-mini-apps-router` or upgrading from 0.2.

With `@vkma.dev/create-app`, accept the skills prompt or pass `--skills`.
Run `npm run skills:sync` to restore links after cloning. In other projects,
link the router skills into `.agents/skills/` for Codex and OpenCode from
your app root (Node.js 22.20+):

```sh
npx skills sync --include '@vkma.dev/router' -a codex -a opencode
```

With pnpm 12.11+, you can instead use `pnpm approve` and select the router's
skills and `.agents/skills` directory. Agents can also read
`node_modules/@vkma.dev/router/skills/<name>/SKILL.md` directly.
See the [setup and example prompt](https://vkma.dev/en/mcp/#vkma-router).

## Use

Declare a view hub, its panels and overlays, then mount the router:

```tsx
// panels/profile/profile.panel.ts, the one place the "profile" view key is written
import { defineView } from "@vkma.dev/router/preset";

export const profileView = defineView("profile");

// "index" owns "/", "$id" declares a typed path param
export const profilePanel = profileView.panel("index", {}, () => import("./profile.ui"));
export const profileSettingsPanel = profileView.panel(
    "settings",
    {
        // loaders run before the panel mounts; read them with usePanelLoaderData(profilePanel)
        loader: async () => ({ user: await bridge.send("VKWebAppGetUserInfo") }),
    },
    () => import("./profile.ui"),
);
```

```tsx
import { createRouter } from "@tanstack/react-router";
// app.tsx, the app tree + the router
import { createApp, AppRootShell } from "@vkma.dev/router/preset";

export const app = createApp({
    root: AppRootShell, // or your own shell (Epic/Tabbar, SplitCol sidebar…)
    views: [profileView /* … */],
    modals: {/* keyed entries */},
    popouts: {/* keyed entries */},
});

export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks,
    history: createVkHistory({ mode: "hash" }).history, // or "hash-param"
    defaultNotFoundComponent: NotFound,
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
```

```tsx
// main.tsx, mount + the host contract
import bridge from "@vkma.dev/bridge";
import { createBridgeSync, createSwipeBackManager } from "@vkma.dev/router";

void bridge.send("VKWebAppInit");
createBridgeSync({ history: router.history, bridge });
createSwipeBackManager({ history: router.history, bridge });

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <RouterProvider router={router} />
    </StrictMode>,
);
```

In components, navigate with typed handles, for example `const navigator = useNavigator(); navigator.push(profileSettingsPanel, {})`. Render router links out of any component with `createVkLink(TabbarItem)`.

## Native exit vs panel swipe

`createSwipeBackManager({ history, bridge })` enables the native **exit**
gesture at the first entry and disables it deeper in local history. Standard
mini apps (the default `appType: "standard"`) send only
`VKWebAppSetSwipeSettings`; `appType: "internal"` sends only
`VKWebAppEnable/DisableSwipeBack`. `enabled: false` always disables native exit.
`manager.setOverride(boolean | null)` overrides only native exit.

`useEnableSwipeBack(false, panelHandle)` separately prevents VKUI's **in-app
panel swipe** while that panel is active, without requiring a native manager.
`true` permits a swipe only when a previous panel exists in the current view.
Without a panel reference the hook is app-global; any active `false` wins.

`createApp({ inflate: false })` disables cold deep-link replay in both the
auto-shell and `useInflate`; an explicit shell/hook argument overrides it.
A cold restored popout gets the same screen without the popout below it,
so first back closes only the popout, including when it covers a modal.
Warm history is never reconstructed.

## Index panel route ids

Index URLs remain `/`; their panel route id is now `/view:<view>/index`
(previously `/view:<view>/`). Local modal route ids below an index panel
use that same wrapper prefix. Typed handles update automatically; replace
raw route-id strings in data hooks. The `/view:<view>/index/` leaf is only
a matching detail: panel loader/search/context live on the wrapper and
remain available while its modal routes are open.

## Entry points

| Import                    | Surface                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `@vkma.dev/router`        | core: `createVkHistory`, panels-stack helpers, `createBridgeSync`, `createSwipeBackManager`                           |
| `@vkma.dev/router/react`  | data hooks (`usePanelParams`, `usePanelSearch`, `usePanelLoaderData` with departing-panel freeze, `usePanelsHistory`) |
| `@vkma.dev/router/vkui`   | VKUI hosts: `VkView`, `Modals`, `Popouts`, `NotFound`                                                                 |
| `@vkma.dev/router/preset` | the `createApp` builders + sugar: `AppRootShell`, `useActiveStory`, `useNavigator`, `createVkLink`, `useInflate`      |

## Decisions and design

`DESIGN.md` in the repo is the source of truth for every decision (the URL/history model, the `VkView` static-children world, overlay choreography, the v1 scope), with spike verdicts and implementation notes. The package [AGENTS.md](https://github.com/pajecawav/vkma/tree/master/packages/router/AGENTS.md) is the contributor entry.

## License

MIT.

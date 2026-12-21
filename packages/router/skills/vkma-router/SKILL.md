---
name: vkma-router
description: Set up @vkma.dev/router in a VK Mini App, choose an integration layer, or build and troubleshoot the app shell, VKUI Epic tabs, sidebar and not-found handling.
---

# Set up VK Mini Apps navigation

Find the router creation site, the app entry point and any custom root. Check
the installed version and declarations before adapting examples. For a focused
task, use the matching skill directly. If it isn't registered, read
`node_modules/@vkma.dev/router/skills/<name>/SKILL.md` in the app.

- `vkma-router-panels` — screens, typed links, route data or a crash during exit.
- `vkma-router-overlays` — modal routes, masks, popouts or dismissal order.
- `vkma-router-history` — deep links, Bridge sync, Back destinations or gestures.
- `vkma-router-migration` — replacing `@vkontakte/vk-mini-apps-router` or upgrading from 0.2.

## Choose the integration

Keep the layer the app already uses. The package root provides React-free
history and Bridge sync. `/react` adds panel data hooks. `/vkui` adds individual
hosts for a custom tree. For a new VKUI app, use `/preset` with
`@tanstack/react-router`, React and `@vkontakte/vkui`. Check peer ranges in
the installed package. Reuse the app's `@vkma.dev/bridge` or `@vkontakte/vk-bridge`.

## Mount one router

1. Declare each view in its own module. For a new home view with an existing
   default-exported `home.ui.tsx`:

```ts
// src/panels/home/home.panel.ts
import { defineView } from "@vkma.dev/router/preset";

export const homeView = defineView("home");
export const homePanel = homeView.panel("index", {}, () => import("./home.ui"));
```

2. Register all views together. Only one panel owns `/` (`index`). Other tabs
   need unique paths such as `feed` even though they have distinct view keys.

```ts
// src/app.ts
import { createRouter } from "@tanstack/react-router";
import { createApp, createVkHistory, NotFound } from "@vkma.dev/router/preset";
import { homeView } from "./panels/home/home.panel";

export const app = createApp({ views: [homeView] });
export const vkHistory = createVkHistory();
export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks,
    history: vkHistory.history,
    defaultNotFoundComponent: NotFound,
});
```

3. Mount `<RouterProvider router={router} />` from `@tanstack/react-router`
   inside the app's VKUI providers. In the entry point, send `VKWebAppInit`
   once and connect `createBridgeSync` and `createSwipeBackManager` to
   `router.history` after router creation. See `vkma-router-history` for
   host wiring, especially if the app uses `hash-param`.

## Custom tabs and sidebar

The default `AppRootShell` renders the active view and overlays. For custom
navigation, pass a `root` component to `createApp`. It receives `{ app }`;
import the router components and hooks below from `/preset`.

```tsx
export function AppShell({ app }: { app: AppHandle }) {
    useInflate(app);
    const activeStory = useActiveStory(app);
    if (activeStory === null) return <NotFound />;
    return (
        <>
            <Epic activeStory={activeStory}>
                {Object.entries(app.views).map(([key, view]) => (
                    <VkView key={key} view={view} nav={key} />
                ))}
            </Epic>
            <Modals entries={app.modals} />
            <Popouts entries={app.popouts} />
        </>
    );
}
```

Import `Epic` from VKUI. Add the tab bar and sidebar using the same view keys
and panel handles. Derive selection from `activeStory`; `Epic` reads `nav`
from each child element before `VkView` renders. A fallback to the first tab
on an unknown URL can leave a lazy panel loading forever.

Run the app's build. Open `/` and a deep link into another tab, compare mobile
and desktop selection, then try an unknown path. Expect the not-found screen.

## References

- [Router setup](https://vkma.dev/en/router.md) — compare the entry point, providers and router creation with a complete example.
- [Router concepts](https://vkma.dev/en/router/concepts.md) — choose a package entry point and check panel lifetimes during navigation.
- [VKWebAppInit](https://dev.vk.ru/ru/bridge/VKWebAppInit) — check VK's startup requirements before wiring host navigation.

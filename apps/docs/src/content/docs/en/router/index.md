---
title: "VK Mini Apps navigation"
description: "Connect the router, declare panels and configure back navigation inside VK."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/router` connects [TanStack Router](https://tanstack.com/router) to VKUI panels and VK host navigation. Use it for screen transitions, deep links, modals and system back navigation.

For a new project, use the [`router` preset](/en/create-app/). The example below connects an existing React app.

## Installation

```sh
npm install @vkma.dev/router @tanstack/react-router @vkma.dev/bridge @vkma.dev/vkui-bridge @vkontakte/vkui
# or: pnpm add / yarn add / bun add
```

The example uses React 18 or 19, VKUI 8 and `@vkma.dev/bridge`.

## Panels and router

Create `src/app.tsx` with two screens. A `View` groups panels with back navigation between them:

```tsx
// src/app.tsx
import { createRouter } from "@tanstack/react-router";
import {
    createApp,
    createVkHistory,
    defineView,
    NotFound,
    useNavigator,
    usePanelParams,
} from "@vkma.dev/router/preset";
import { Button, PanelHeader, PanelHeaderBack } from "@vkontakte/vkui";
import type { ReactElement } from "react";

const mainView = defineView("main");
export const homePanel = mainView.panel("index", { component: HomePanel });
export const itemPanel = mainView.panel("item/$id", { component: ItemPanel });

const app = createApp({ views: [mainView] });

export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks,
    history: createVkHistory().history,
    defaultNotFoundComponent: NotFound,
});

function HomePanel(): ReactElement {
    const navigator = useNavigator();
    return (
        <>
            <PanelHeader>Home</PanelHeader>
            <Button onClick={() => void navigator.push(itemPanel, { id: "1" })}>Open item</Button>
        </>
    );
}

function ItemPanel(): ReactElement {
    const { id } = usePanelParams(itemPanel);
    const navigator = useNavigator();
    return (
        <PanelHeader before={<PanelHeaderBack onClick={() => navigator.back()} />}>
            Item {id}
        </PanelHeader>
    );
}
```

`"index"` maps to `/`, and `"item/$id"` defines the `id` parameter. Passing `itemPanel` to `navigator.push` lets TypeScript check navigation parameters.

## Connecting the app

```tsx
// src/main.tsx
import { RouterProvider } from "@tanstack/react-router";
import bridge from "@vkma.dev/bridge";
import { createBridgeSync, createSwipeBackManager } from "@vkma.dev/router";
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";
import { createRoot } from "react-dom/client";
import { router } from "./app";
import "@vkontakte/vkui/dist/vkui.css";

void bridge.send("VKWebAppInit");
createBridgeSync({ history: router.history, bridge });
createSwipeBackManager({ history: router.history, bridge });

createRoot(document.getElementById("root")!).render(
    <VKBridgeConfigProvider>
        <RouterProvider router={router} />
    </VKBridgeConfigProvider>,
);
```

Open the app inside VK and test navigation to an item and back. By default, screen URLs use the hash, such as `#/item/1`. See [History and the host](/en/router/history/) for other modes.

## Next

- [Set up the router skills in Codex and OpenCode](/en/mcp/#vkma-router)
- [Concepts and choosing imports](/en/router/concepts/)
- [Panels, data and links](/en/router/views-and-panels/)
- [Modals and popouts](/en/router/modals-and-popouts/)
- [History and the host](/en/router/history/)
- [Migrating from vk-mini-apps-router](/en/router/migration/)

## Links

- [npm: @vkma.dev/router](https://www.npmjs.com/package/@vkma.dev/router)

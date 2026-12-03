---
title: "Views and panels: defineView and typed handles"
description: 'defineView and definePanel: typed handles, animation order, and owning "/".'
sidebar:
    order: 2
    label: "Views and panels"
---

Declare a `View`, then add panels with its `panel` method. Keep the returned objects to use in navigation and data hooks.

## The view hub

```tsx
// src/panels/plans/plans.panel.tsx
import { defineView } from "@vkma.dev/router/preset";

export const plansView = defineView("plans");

export const plansPanel = plansView.panel(
    "index",
    {
        loader: async () => ({ ready: true }),
        staleTime: 30_000,
    },
    () => import("./plans.ui"),
);

export const meetingPanel = plansView.panel(
    "meeting/$id",
    { loader: async () => ({ title: "Meeting" }) },
    () => import("./meeting.ui"),
);
```

The first `panel` argument sets the path, the second contains route options, and the third loads the component on demand. The component file must have a default export.

Declare panels in navigation order, such as a list followed by details. VKUI uses that order for animation direction.

Keep declarations in `<view>.panel.tsx` and components in `<name>.ui.tsx`. Components import their panels from the declaration file, not `app.tsx`. Annotate component return types with `ReactElement` to avoid circular type inference errors.

## Types from options

The `params`, `search` and `loaderData` types derive from the panel's own options:

| Option                  | Data                           |
| ----------------------- | ------------------------------ |
| A `$id` path segment    | `params.id` with type `string` |
| `validateSearch` result | Search parameter type          |
| `loader` result         | Loader data type               |

`"index"` maps to `/`. Panel paths must be unique across the app. If one `View` already contains `index`, use distinct paths such as `invitations` and `profile` for the other views' initial panels.

## The app

```tsx
// src/app.tsx
import { createRouter } from "@tanstack/react-router";
import { createApp, createVkHistory, NotFound } from "@vkma.dev/router/preset";
import { plansView } from "./panels/plans/plans.panel";

export const app = createApp({
    views: [plansView],
});

export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks,
    history: createVkHistory({ mode: "hash" }).history,
    defaultNotFoundComponent: NotFound,
});
```

The app uses `AppRootShell` by default. To provide a custom shell with tabs, pass a component as `root`:

```tsx
import {
    type AppHandle,
    Modals,
    NotFound,
    Popouts,
    useActiveStory,
    useInflate,
    VkView,
} from "@vkma.dev/router/preset";
import { Epic } from "@vkontakte/vkui";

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

Add your own `tabbar` and navigation between views to `Epic`. Pass `nav` matching the view key, as shown above. Render `NotFound` for an unknown address, not the first tab.

## Data and navigation inside a panel

```tsx
// src/panels/plans/meeting.ui.tsx
import { useNavigator, usePanelLoaderData, usePanelParams } from "@vkma.dev/router/preset";
import { PanelHeader, PanelHeaderBack } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { meetingPanel } from "./plans.panel";

export default function MeetingPanel(): ReactElement {
    const { id } = usePanelParams(meetingPanel);
    const data = usePanelLoaderData(meetingPanel);
    const navigator = useNavigator();

    return (
        <PanelHeader before={<PanelHeaderBack onClick={() => navigator.back()} />}>
            {data?.title ?? "Meeting"} {id}
        </PanelHeader>
    );
}
```

Pass the panel reference itself to the hooks. Use `usePanelSearch(meetingPanel)` for search parameters when the route has `validateSearch`. Loader data may be `undefined` before it arrives, so account for that when rendering.

To navigate from an event handler, call `navigator.push(meetingPanel, { id: "1" })`. Use `replace` with the same arguments to replace the current entry.

Links out of any component go through `createVkLink`:

```tsx
import { createVkLink } from "@vkma.dev/router/preset";
import { CellButton } from "@vkontakte/vkui";
import { meetingPanel } from "./plans.panel";

const CellButtonLink = createVkLink(CellButton);

<CellButtonLink page={meetingPanel} params={{ id: "1" }}>
    Open
</CellButtonLink>;
```

`preload="intent"` by default: the chunk and loader data are fetched on hover/focus/touchstart, before the tap. Overlays live in [modals and popouts](/en/router/modals-and-popouts/), URL modes in [history](/en/router/history/).

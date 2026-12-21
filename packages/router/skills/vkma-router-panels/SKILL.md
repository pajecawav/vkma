---
name: vkma-router-panels
description: Add or debug VKUI screens and typed links in @vkma.dev/router. Use for defineView, panel params, search validation, loaders, lazy UI, transition direction or a missing match during Back.
---

# Panels, data and links

Find the panel that links to the new screen. If a swipe should return to that
panel, put both in the same view. A new tab needs a new `defineView` registered
in `createApp` and a matching tab in the shell (see `vkma-router`).

Use panel handles throughout a `createApp` tree. It is built at runtime, so raw
TanStack string destinations lose the handles' parameter checks. In an existing
inline `views` map, reuse `app.panels["feed/post/$id"]` and wrap lazy options in
`panel()` rather than converting every view.

## Add a panel to an existing view

1. Find the `defineView` declaration, usually in `src/panels/<view>/<view>.panel.ts`.
   Register panels in navigation order: VKUI uses child order for animation direction.
   Paths are app-wide. Only one `index` owns `/`; use unique paths for other tabs.
2. Export the handle. Use distinct parameter names for distinct entities:
   given `post/$id` and `author/$authorId`, starting at `#/author/7` won't
   invent a previous post with ID 7. Earlier panels with missing parameters
   are skipped when the preset reconstructs history.

```ts
// In feed.panel.ts, after the post panel
export const authorPanel = feedView.panel(
    "author/$authorId",
    {
        validateSearch: (input: Record<string, unknown>): { tab?: "posts" } =>
            input.tab === "posts" ? { tab: "posts" } : {},
        loader: async ({ params }: { params: { authorId: string } }) => ({
            title: `Author ${params.authorId}`,
        }),
    },
    () => import("./postAuthor.ui"),
);
```

3. Keep the lazy factory in the **third argument**. Name the UI module so the
   declaration sorts first. To avoid inference cycles (TS7022), import the
   handle from that declaration and annotate the default component's return type.

```tsx
// postAuthor.ui.tsx
import {
    useNavigator,
    usePanelLoaderData,
    usePanelParams,
    usePanelSearch,
} from "@vkma.dev/router/preset";
import { PanelHeader, PanelHeaderBack } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { authorPanel } from "./feed.panel";

export default function AuthorPanel(): ReactElement {
    const { authorId } = usePanelParams(authorPanel);
    const search = usePanelSearch(authorPanel);
    const data = usePanelLoaderData(authorPanel);
    const nav = useNavigator();
    return (
        <PanelHeader before={<PanelHeaderBack onClick={() => nav.back()} />}>
            {data?.title ?? authorId}
            {search?.tab === "posts" ? " · Posts" : ""}
        </PanelHeader>
    );
}
```

4. Type destructured loader inputs explicitly; the handle infers the loader's
   result. Replace the sample with the app's data source. Keep writes in action
   handlers: `createVkLink` can preload data on hover, focus or touchstart.
   Handle missing loader data while pending. Use `beforeLoad` for route guards
   and `errorComponent` for failures; let `notFound()` reach the not-found UI.

## Link to the panel

Create `const CellLink = createVkLink(RichCell)` once at module scope using
`createVkLink` from `/preset` and `RichCell` from VKUI. In the source panel:

```tsx
<CellLink page={authorPanel} params={{ authorId: "7" }}>
    View author
</CellLink>
```

For an action, get `const nav = useNavigator()` and call
`void nav.push(authorPanel, { authorId: "7" }, { search: { tab: "posts" } })`.
Pass `{}` as the second argument for parameterless handles. Use `replace` when
Back should skip the current entry; it still animates.

## Diagnose a crash during Back

`VkView` keeps the departing panel mounted while its match can already be gone.
If the error says “Could not find an active match”, inspect **the screen being
left**. Use `usePanelParams(handle)`, `usePanelSearch(handle)` and
`usePanelLoaderData(handle)` from `/react` or `/preset` in place of raw TanStack
data hooks there. They retain the last values during the exit animation.
Keep `VkView`'s static panel children; an `Outlet` alone breaks the transition.

## Verify the change

Run the app's typecheck or build. Navigate from a post to the author and back:
the outgoing title should remain visible until the transition ends. Open
`#/author/7?tab=posts` in a fresh tab, then try an invalid tab. Confirm the
fallback and Back destination separately from the warm path.

## References

- [Views and panels](https://vkma.dev/en/router/views-and-panels.md) — trace types from a view declaration through loader data to a navigation call.
- [Router concepts](https://vkma.dev/en/router/concepts.md) — check which data hooks keep the outgoing panel readable during Back.

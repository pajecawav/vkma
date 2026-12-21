---
name: vkma-router-migration
description: Migrate a VK Mini App from @vkontakte/vk-mini-apps-router to @vkma.dev/router, or upgrade @vkma.dev/router from 0.2 with changed index route IDs and swipe controls.
---

# Migrate VK Mini Apps navigation

Identify the source package and version from imports and the lockfile. If the
app already uses `@vkma.dev/router` 0.2, skip to the upgrade section.

## Replace @vkontakte/vk-mini-apps-router

This is a behavioral migration. Start with a list of existing URLs, their views,
the overlay stack and the expected Back destination. Keep one real deep link
per route family as a regression check.

1. Install `@vkma.dev/router` and `@tanstack/react-router` using the project's
   package manager. Check their peers against the app's React and VKUI versions.
   Keep the existing Bridge instance. `createHashRouter` maps to
   `createVkHistory().history`, `createHashParamRouter` to
   `createVkHistory({ mode: "hash-param" }).history`. For `createBrowserRouter`,
   omit `history` and check the server's nested-path fallback.
2. Group routes by view. Replace `:id` with `$id`, preserve public paths and
   declare each panel with `view.panel` in navigation order. Only one `index`
   can own `/`. Replace manual `hierarchy` with declaration order. Earlier
   panels need parameters available on the target to be replayed automatically.
3. Replace the old provider with TanStack's `RouterProvider`. Follow
   `vkma-router` for `createApp`, `routeTree`, `routeMasks` and the shell.
   Remove old listeners and provider options such as `interval` and `throttled`.
   Connect `createBridgeSync` and `createSwipeBackManager` after router creation;
   use `vkma-router-history` for the `hash-param` converters.
4. Replace `useRouteNavigator()` with `useNavigator()` and named destinations
   with panel handles. Replace `RouterLink` with `createVkLink(Component)`.
   Move `useParams` and `useSearchParams` to `usePanelParams(handle)` and
   `usePanelSearch(handle)` with `validateSearch` on the panel.
5. Move sheets to panel `modals` or `defineGlobalModal` and render a
   `ModalPageSurface` or `ModalCardSurface`. Register popout components and
   replace element arguments with serializable props (`vkma-router-overlays`).

For example, move `/item/:id` into a view and export the destination:

```ts
import { defineView } from "@vkma.dev/router/preset";

export const mainView = defineView("main");
export const homePanel = mainView.panel("index", {}, () => import("./start.ui"));
export const itemPanel = mainView.panel("item/$id", {}, () => import("./product.ui"));
```

In the list, call `void nav.push(itemPanel, { id: "7" })` from an action or
use `page={itemPanel} params={{ id: "7" }}` on a `createVkLink` component.
In `product.ui.tsx`, read `const { id } = usePanelParams(itemPanel)`. Use
`/preset` imports and explicit `ReactElement` return types for the UI modules.

| Old call                                       | Replacement                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| `useActiveVkuiLocation` / `useGetPanelForView` | Let `VkView` select the panel and `useActiveStory(app)` select the tab |
| `useMetaParams`                                | Read `location.state` via `useRouterState`                             |
| `useFirstPageCheck`                            | `!router.history.canGoBack()`                                          |
| `routeNavigator.block`                         | `nav.block(callback)`; keep and call the returned unblock function     |

Search for remaining imports before removing the old dependency. Check for
duplicate `VKWebAppSetLocation` sends after the cutover.

## Upgrade @vkma.dev/router from 0.2

- Replace raw `/view:<key>/` index route IDs with the panel handle. The new ID
  is `/view:<key>/index`; local modal IDs inherit that prefix. The trailing
  slash leaf is a matching detail. Keep public paths unchanged.
- Move native exit overrides to the manager's `setOverride(false)` and reset
  with `setOverride(null)`. Keep `useEnableSwipeBack(false, panelHandle)` for
  the VKUI panel gesture only.

## Verify the migration

Build the app. Replay each saved link in a fresh tab, compare the selected
view, panel, search and overlay stack, then walk Back. Repeat from the UI.
Check unknown URLs and `/` after returning from a modal. Report device coverage
for panel swipe and native exit separately.

## References

- [Migration guide](https://vkma.dev/en/router/migration.md) — look up replacements for legacy routes, hooks and overlays, or go to “Upgrading from router 0.2” for index IDs and swipe controls.
- [Router history](https://vkma.dev/en/router/history.md) — match the old public link format to the new history configuration.

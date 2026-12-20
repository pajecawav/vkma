---
title: "Migrating from vk-mini-apps-router"
description: "Migrate routes, navigation, overlays and data hooks."
sidebar:
    order: 5
    label: "Migration"
---

`@vkma.dev/router` is not a drop-in replacement for `@vkontakte/vk-mini-apps-router`. Migrate routes and panels first, followed by navigation, overlays and host integration.

## Routes and setup

1. Install the dependencies from the [setup guide](/en/router/).
2. Declare views with `defineView` and panels with `view.panel`.
3. Create an app with `createApp`, then pass its `routeTree` and `routeMasks` to TanStack's `createRouter`.
4. Replace `RouterProvider` with the component from `@tanstack/react-router`.
5. Connect bridge synchronization and back-gesture management.

Replace the flat list with `view` and `panel` fields with panels declared inside a view:

```tsx
import { defineView } from "@vkma.dev/router/preset";
import { HomePanel, ItemPanel } from "./screens";

export const mainView = defineView("main");
export const homePanel = mainView.panel("index", { component: HomePanel });
export const itemPanel = mainView.panel("item/$id", { component: ItemPanel });
```

Use `$id` rather than `:id` for path parameters. Panel paths must be unique across the app. Declaration order determines VKUI animation direction.

| Old factory             | New `createRouter` setup                                   |
| ----------------------- | ---------------------------------------------------------- |
| `createHashRouter`      | `history: createVkHistory().history`                       |
| `createHashParamRouter` | `history: createVkHistory({ mode: "hash-param" }).history` |
| `createBrowserRouter`   | Omit `history`                                             |

Both hash modes read links written in the other hash format. For browser history, configure your server to return the app for nested paths.

## Navigation and links

In components, use `useNavigator()` from `@vkma.dev/router/preset`. Pass a declared panel instead of an object containing a panel name:

```ts
const navigator = useNavigator();
void navigator.push(itemPanel, { id: "1" });
navigator.back();
```

Use `replace` to replace the current entry. Use `backToFirst` to return to the start of history.

Replace `RouterLink` with `createVkLink(Component)` and pass `page={itemPanel}` with its parameters. See the [panel guide](/en/router/views-and-panels/) for an example.

String paths and TanStack `Link` remain available, but in a `createApp` tree they do not check parameters in the same way as declared panel references.

## Modals and popouts

Declare panel modals in `modals` and global modals with `defineGlobalModal`. The modal component must use `ModalPageSurface` or `ModalCardSurface`.

```ts
void navigator.showModal(itemPanel.modals.details, { params: { id: "1" } });
navigator.hideModal();
```

This example assumes `itemPanel` declares a `details` modal. Pass `app.routeMasks` to `createRouter` to keep the panel's address in the browser when opening a modal.

Popouts are no longer passed to the navigator as React elements. Register the component in the panel's or app's `popouts` and pass serializable data only:

```ts
navigator.showPopout(itemPanel.popouts.confirm, { itemId: "1" });
navigator.hidePopout();
```

The component receives `onClose` from the router. For VKUI 8's `Alert`, pass it as `onClosed` to remove the dialog after its animation. See [modals and popouts](/en/router/modals-and-popouts/) for full declarations and examples.

## Hooks

| Old API                                        | Replacement                                                                 |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| `useParams({ panel: id })`                     | `usePanelParams(panelHandle)`                                               |
| `useSearchParams`                              | `usePanelSearch(panelHandle)` and `validateSearch` in the panel declaration |
| `useMetaParams`                                | `location.state` through `useRouterState`                                   |
| `useActiveVkuiLocation` / `useGetPanelForView` | Render with `VkView`; get the active view with `useActiveStory(app)`        |
| `useFirstPageCheck`                            | `!router.history.canGoBack()`                                               |
| `useBlocker` / `routeNavigator.block`          | `navigator.block(callback)` or TanStack `useBlocker`                        |
| `useEnableSwipeBack`                           | `useEnableSwipeBack(enabled, panelHandle)` — VKUI panel swipe only          |

Use the package's data hooks inside panels rather than the corresponding TanStack hooks directly. They retain the departing panel's data during back animations.

## Deep links and the app shell

The default `AppRootShell` restores preceding panel history when a deep link opens. Pass `inflate: false` to `createApp` to disable this. In a custom shell, `useInflate` performs this work.

For an app with several tabs, compose your own `Epic` with a `VkView` for each view. See the [panel guide](/en/router/views-and-panels/) for an example.

The old `RouterProvider` props `interval` and `throttled` are not carried over. Before releasing, test navigation, deep links, back navigation from overlays and system gestures on your target devices.

## Upgrading from router 0.2

- `useEnableSwipeBack` now controls VKUI panel swipes only. To override native exit, use `swipeBack.setOverride` on the manager returned by `createSwipeBackManager`. See [history and the host](/en/router/history/) for setup.
- Index-panel route ids change from `/view:<view>/` to `/view:<view>/index`; local modal ids inherit that wrapper prefix. Typed handles update automatically. Replace raw route-id strings in data hooks with the panel handle. URLs and modal deep links stay unchanged.

---
title: "Router concepts"
description: "Views, panels, screen addresses, choosing imports and data hooks."
sidebar:
    order: 1
    label: "Concepts"
---

A panel defines a screen with its own address. A `View` groups panels for back navigation. A modal belongs to a panel route or opens globally. A popout has no separate route and stores its state in browser history.

URL data can be shared in a link. Props stored in `history.state` are not included in that link.

Coming from the old `@vkontakte/vk-mini-apps-router`? Start with the [migration page](/en/router/migration/).

## Choosing imports

For a VKUI app, use `@vkma.dev/router/preset`. It provides panel declarations, the navigator, hooks and router components.

| Import                    | When to use it                                          |
| ------------------------- | ------------------------------------------------------- |
| `@vkma.dev/router/preset` | Configure a VKUI app with `createApp` and `defineView`  |
| `@vkma.dev/router`        | History and bridge integration without React components |
| `@vkma.dev/router/react`  | Data hooks for custom route setup                       |
| `@vkma.dev/router/vkui`   | Individual VKUI integration components                  |

Host synchronization supports both `@vkma.dev/bridge` and `@vkontakte/vk-bridge`.

## The package adds to TanStack

Install `@tanstack/react-router` alongside the package. Use its `loader`, `beforeLoad`, `validateSearch` and `pendingComponent` options for data loading and search validation.

Pass declared panel and modal references to type-check navigation. String paths are available as an alternative, but do not provide the same parameter checking in a tree created with `createApp`.

## Navigation tools

| Tool                      | Purpose                                                      |
| ------------------------- | ------------------------------------------------------------ |
| `useNavigator()`          | Navigate, go back, open and close overlays, block navigation |
| `createVkLink(Component)` | Link to a panel with parameter checking                      |

Both take panel handles instead of strings, see [views and panels](/en/router/views-and-panels/).

## Panels stay mounted

Do not assume a hidden panel is unmounted. Check whether it is active before performing actions intended only for the open screen.

Panel declaration order determines VKUI animation direction. Declare panels from the initial screen to detail screens. `replace` changes the history entry but does not disable animation.

Details in [views and panels](/en/router/views-and-panels/).

### Data hooks during the back animation

In panel components, use `usePanelParams`, `usePanelSearch` and `usePanelLoaderData` instead of the corresponding TanStack hooks directly. During back navigation, a route may be inactive while its panel is still animating. The package hooks retain its last data and do not throw because the route is no longer active.

## Next

- [Panels and data](/en/router/views-and-panels/)
- [Modals and popouts](/en/router/modals-and-popouts/)
- [History and the host](/en/router/history/)
- [Migration](/en/router/migration/)

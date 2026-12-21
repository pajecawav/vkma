---
name: vkma-vkui-bridge
description: Connect React and VKUI to VK host settings with @vkma.dev/vkui-bridge, migrate @vkontakte/vk-bridge-react hooks, or diagnose stale themes, doubled safe-area insets and incorrect adaptive layouts.
---

# Apply VK host settings to VKUI

Find the React entry point and the owner of `ConfigProvider`,
`AdaptivityProvider` and `AppRoot`. Check the installed peer versions.
The `vkui` and `router` starters already use `VKBridgeConfigProvider`.

## Standard app shell

Keep the app's single `VKWebAppInit` call at startup and the VKUI stylesheet
import. Wrap the app or its `RouterProvider` once. For example:

```tsx
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";
import type { ReactNode } from "react";

export function Shell({ children }: { children: ReactNode }) {
    return <VKBridgeConfigProvider>{children}</VKBridgeConfigProvider>;
}
```

This replaces the three providers above. It uses `AppRoot` in full mode
and selects `vkcom` for `vk_platform=desktop_web`. Explicit `ConfigProvider`
props win: remove a fixed `colorScheme` to follow the host. For an app
with a theme selector, omit that prop when the user chooses automatic mode.

## Custom shell or migration

Keep a custom provider tree if it needs its own `AppRoot` mode or inset
handling. Replace hooks from `@vkontakte/vk-bridge-react` at the component
that owns each setting. Import the replacements from `@vkma.dev/vkui-bridge`:

- `useAppearance()` → `useBridgeAppearance()` for `ConfigProvider.colorScheme`.
- `useInsets()` → `useBridgeInsets()` for `AppRoot.safeAreaInsets`. Check
  for CSS adding the same inset again.
- `useAdaptivity()` → `transformVKBridgeAdaptivity(useBridgeAdaptivity())`.
  Spread the transformed props on `AdaptivityProvider`.

The hooks use the default `@vkma.dev/bridge` instance. Remove redundant
manual subscriptions for settings now owned by the hooks.

## Diagnose and verify

Compare the initial `VKWebAppGetConfig` response with subsequent events:

- **Theme:** outside the host, `undefined` lets VKUI choose. Inside VK,
  toggle the host theme without reloading. A `VKWebAppUpdateConfig`
  theme update needs both `appearance` and `scheme` keys.
- **Insets:** check `VKWebAppUpdateInsets` and `VKWebAppUpdateConfig.insets`.
  Open and close the keyboard. A bottom inset above 150 becomes zero so
  the keyboard height doesn't become permanent padding.
- **Layout:** check for both `viewport_width` and `viewport_height`.
  A `force_mobile_compact` directive should yield mobile width and compact
  density even in a wide viewport.

Build the consumer. Report which transitions were checked in a VK client
and which were simulated. A standalone resize alone can't test host events.

## References

- [VKWebAppGetConfig](https://dev.vk.ru/ru/bridge/VKWebAppGetConfig) and [VKWebAppUpdateConfig](https://dev.vk.ru/ru/bridge/VKWebAppUpdateConfig) — compare payload fields and platform support.
- [Provider defaults](https://vkma.dev/en/vkui-bridge/provider.md) and [hook rules](https://vkma.dev/en/vkui-bridge/hooks.md) — check how host settings reach VKUI.
- [VKUI agent docs](https://vkui.io/overview/agents/) — look up component props for the installed VKUI version.

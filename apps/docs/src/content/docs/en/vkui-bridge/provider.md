---
title: "VKBridgeConfigProvider settings"
description: "VKUI settings from the host, theme overrides and provider limitations."
sidebar:
    order: 2
    label: "Provider"
---

`VKBridgeConfigProvider` configures VKUI using host data. Place it around your app's root component:

```tsx
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";

<VKBridgeConfigProvider>
    <App />
</VKBridgeConfigProvider>;
```

See the [overview](/en/vkui-bridge/) for a complete entry-point example.

## Defaults

| Setting                                    | Value                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------- |
| `ConfigProvider.colorScheme`               | Host theme                                                                    |
| `ConfigProvider.platform`                  | `"vkcom"` when `vk_platform=desktop_web`, otherwise VKUI detects the platform |
| `ConfigProvider.isWebView`                 | The result of `bridge.isWebView()`                                            |
| `ConfigProvider.hasCustomPanelHeaderAfter` | `true`, to leave room for host buttons in `PanelHeader`                       |
| Adaptivity                                 | Mode and viewport dimensions from host settings                               |
| `AppRoot.safeAreaInsets`                   | Safe-area insets from host events                                             |
| `AppRoot.mode`                             | `"full"`                                                                      |

## Overrides

The provider accepts `ConfigProvider` props. An explicit value overrides the value from the host. For example, to force a dark theme for the entire app:

```tsx
<VKBridgeConfigProvider colorScheme="dark">
    <App />
</VKBridgeConfigProvider>
```

You can also set `locale` or override `platform` for debugging. If `colorScheme` is not set, the theme continues to follow the host.

The provider does not accept `AppRoot` or `AdaptivityProvider` props. To change `mode`, set custom insets or control adaptivity, connect the VKUI providers yourself and use the [hooks](/en/vkui-bridge/hooks/).

## In a regular browser

Outside a WebView or iframe, the provider does not receive a host theme. VKUI follows the system theme unless you pass `colorScheme`.

The `VKWebAppGetConfig` request may fail and log an error to the console. That error alone does not stop the app. Open the app inside VK to test host settings.

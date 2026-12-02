---
title: "vkui-bridge hooks: appearance, insets, adaptivity"
description: "useBridgeAppearance, useBridgeInsets, useBridgeAdaptivity: signatures and limitations."
sidebar:
    order: 1
    label: "Hooks"
---

Use hooks when you configure VKUI providers yourself or want to read host settings in a component. For standard setup, use [`VKBridgeConfigProvider`](/en/vkui-bridge/).

Import the hooks from `@vkma.dev/vkui-bridge`. They use the default bridge instance. Call them inside a React component or another hook.

## useBridgeAppearance

```ts
function useBridgeAppearance(): ColorSchemeType | undefined;
```

Returns `"light"` or `"dark"`. Returns `undefined` before data arrives and outside a WebView or iframe.

The hook requests `VKWebAppGetConfig` on mount and updates the theme through `VKWebAppUpdateConfig`. Pass its result to `ConfigProvider.colorScheme`. When it is `undefined`, VKUI chooses the theme.

For legacy scheme names, `space_gray` and `vkcom_dark` map to `"dark"`. Other names map to `"light"`.

## useBridgeInsets

```ts
function useBridgeInsets(): SafeAreaInsets | undefined;
```

Returns insets for `AppRoot.safeAreaInsets`. Returns `undefined` until an event with insets arrives.

The hook reads `VKWebAppUpdateInsets` and the `insets` field of `VKWebAppUpdateConfig`. A `bottom` value greater than 150 becomes `0` so the virtual keyboard height does not increase the app's bottom inset.

## useBridgeAdaptivity

```ts
interface BridgeAdaptivity {
    type: "adaptive" | "force_mobile" | "force_mobile_compact" | null;
    viewportWidth: number;
    viewportHeight: number;
}

function useBridgeAdaptivity(): BridgeAdaptivity;
```

Returns the adaptivity mode and viewport dimensions reported by the host. The initial value is:

```json
{ "type": null, "viewportWidth": 0, "viewportHeight": 0 }
```

The hook requests `VKWebAppGetConfig` on mount and receives changes through `VKWebAppUpdateConfig`. Data without `viewport_width` or `viewport_height` does not change the result. An unknown mode becomes `null`. A non-numeric or infinite dimension becomes `0`.

Use `transformVKBridgeAdaptivity` to pass the result to `AdaptivityProvider`:

```tsx
import { transformVKBridgeAdaptivity, useBridgeAdaptivity } from "@vkma.dev/vkui-bridge";
import { AdaptivityProvider } from "@vkontakte/vkui";
import type { ReactNode } from "react";

function HostAdaptivity({ children }: { children: ReactNode }) {
    const adaptivity = useBridgeAdaptivity();

    return (
        <AdaptivityProvider {...transformVKBridgeAdaptivity(adaptivity)}>
            {children}
        </AdaptivityProvider>
    );
}
```

## Resolver functions

To transform events you have already received without React, use these functions:

| Function                                  | Return value                                                       |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `resolveAppearance(data)`                 | The theme from `BridgeConfigData`, including legacy scheme names   |
| `resolveAdaptivity(data)`                 | A `BridgeAdaptivity` object from `BridgeConfigData`                |
| `resolveInsets(event)`                    | Insets from a bridge event, or `null` if it has no applicable data |
| `transformVKBridgeAdaptivity(adaptivity)` | `AdaptivityProvider` props from `BridgeAdaptivity`                 |

`BridgeConfigData` describes `scheme`, `appearance`, `insets`, `adaptivity`, `viewport_width` and `viewport_height`. All fields are optional because the available data depends on the platform.

These functions do not subscribe to events or send host requests.

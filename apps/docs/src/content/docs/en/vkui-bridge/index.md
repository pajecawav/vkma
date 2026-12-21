---
title: "Host theme and adaptivity for VKUI"
description: "React glue between the bridge and VKUI: host theme, insets and adaptivity in one provider."
sidebar:
    order: 0
    label: "Overview"
---

`@vkma.dev/vkui-bridge` applies VK host settings to your VKUI interface. Wrap the app in `VKBridgeConfigProvider` to update its theme, safe-area insets and adaptivity when host settings change.

## Installation

```sh
npm install @vkma.dev/vkui-bridge
# or: pnpm add / yarn add / bun add
```

The package works with [`@vkma.dev/bridge`](/en/bridge/) version `^0.3.0`, VKUI 8 and React 18 or 19. The [create-app](/en/create-app/) `vkui` and `router` presets already include the provider.

## Use

Add the provider to your app entry point:

```tsx
// src/main.tsx
import bridge from "@vkma.dev/bridge";
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@vkontakte/vkui/dist/vkui.css";

// Tell the host the app is ready.
void bridge.send("VKWebAppInit");

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <VKBridgeConfigProvider>
            <App />
        </VKBridgeConfigProvider>
    </StrictMode>,
);
```

The provider already includes `ConfigProvider`, `AdaptivityProvider` and `AppRoot` with `mode="full"`. You do not need to add them again to configure the app root. Keep the `VKWebAppInit` call in your app code. The provider does not send it for you.

## Choosing how to connect

| Task                                                              | What to use                                 |
| ----------------------------------------------------------------- | ------------------------------------------- |
| Connect VKUI to host settings                                     | `VKBridgeConfigProvider`, as shown above    |
| Set a custom theme or other `ConfigProvider` settings             | [Provider props](/en/vkui-bridge/provider/) |
| Configure `AppRoot` yourself or read host settings in a component | [Hooks](/en/vkui-bridge/hooks/)             |

The provider and hooks use the default `@vkma.dev/bridge` instance. You cannot pass a separate instance through props.

## Compatibility

Theme, inset and adaptivity handling follows [`@vkontakte/vk-bridge-react`](https://www.npmjs.com/package/@vkontakte/vk-bridge-react), but uses `@vkma.dev/bridge` for data.

## Next

- [Provider settings](/en/vkui-bridge/provider/)
- [Hooks and their return values](/en/vkui-bridge/hooks/)
- [Agent skill for connecting VKUI to Bridge](/en/mcp/#vkma-vkui-bridge)

## Links

- [npm: @vkma.dev/vkui-bridge](https://www.npmjs.com/package/@vkma.dev/vkui-bridge)

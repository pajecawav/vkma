---
title: "@vkma.dev/vkui-bridge — тема и адаптивность VKUI из моста"
description: "Связка моста и VKUI для React: тема, отступы и адаптивность хоста в одном провайдере."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/vkui-bridge` — набор React-компонентов и хуков, которые связывают [`@vkma.dev/bridge`](/bridge/) и [`@vkontakte/vkui`](https://github.com/VKCOM/VKUI). Провайдер передаёт тему хоста, отступы безопасной области (safe-area insets) и адаптивность из событий моста в готовую оболочку `ConfigProvider`.

```sh
npm install @vkma.dev/vkui-bridge
# или: pnpm add / yarn add / bun add
# peers: @vkma.dev/bridge ^0.2.0, @vkontakte/vkui ^8.0.0, react ^18 | ^19
```

## Использование

`main.tsx` мини-приложения:

```tsx
import bridge from "@vkma.dev/bridge";
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@vkontakte/vkui/dist/vkui.css";

// Сообщаем хосту, что приложение готово: сворачивается экран загрузки, включается история.
void bridge.send("VKWebAppInit");

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <VKBridgeConfigProvider>
            <App />
        </VKBridgeConfigProvider>
    </StrictMode>,
);
```

`VKBridgeConfigProvider` собирает `ConfigProvider` → `AdaptivityProvider` → `AppRoot(mode="full")` со значениями по умолчанию, вычисленными из событий моста: тема из `VKWebAppUpdateConfig` и запроса `VKWebAppGetConfig` при старте, отступы из `VKWebAppUpdateInsets`, платформа `"vkcom"` на `desktop_web`. Пропс, переданный явно, побеждает вычисленное значение. Полная таблица «проп → источник» в [провайдере](/vkui-bridge/provider/), логика источников в [хуках](/vkui-bridge/hooks/).

## Хуки

Каждый хук читает экземпляр моста по умолчанию.

- **`useBridgeAppearance()`** — `ColorSchemeType | undefined`. Приходит событием `VKWebAppUpdateConfig`, при старте запрашивается `VKWebAppGetConfig`. Вне мини-приложения возвращает `undefined` — тему определяет сам VKUI.
- **`useBridgeInsets()`** — `SafeAreaInsets | undefined`. Читает `VKWebAppUpdateInsets` и поле `insets` конфига. `bottom` больше 150 обнуляется, так отсекается виртуальная клавиатура.
- **`useBridgeAdaptivity()`** — `{ type, viewportWidth, viewportHeight }`. `type` — режим, выбранный хостом (`adaptive`, `force_mobile`, `force_mobile_compact` или `null`) плюс viewport на момент изменения.

## Совместимость

Провайдер и хуки повторяют семантику [`@vkontakte/vk-bridge-react`](https://www.npmjs.com/package/@vkontakte/vk-bridge-react) один в один.

## Дальше

- [Хуки](/vkui-bridge/hooks/) — сигнатуры и ограничения трёх хуков.
- [Провайдер](/vkui-bridge/provider/) — `VKBridgeConfigProvider` и перекрытия.

## Ссылки

- [npm: @vkma.dev/vkui-bridge](https://www.npmjs.com/package/@vkma.dev/vkui-bridge)

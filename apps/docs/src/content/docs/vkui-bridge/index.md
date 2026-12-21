---
title: "Тема и адаптивность VKUI из моста"
description: "Связка моста и VKUI для React: тема, отступы и адаптивность хоста в одном провайдере."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/vkui-bridge` передаёт настройки хоста VK в интерфейс на VKUI. Оберните приложение в `VKBridgeConfigProvider`, чтобы тема, отступы безопасной области и адаптивность обновлялись при изменениях в хосте.

## Установка

```sh
npm install @vkma.dev/vkui-bridge
# или: pnpm add / yarn add / bun add
```

Пакет работает с [`@vkma.dev/bridge`](/bridge/) версии `^0.3.0`, VKUI 8 и React 18 или 19. В пресетах `vkui` и `router` генератора [create-app](/create-app/) провайдер уже подключён.

## Использование

Добавьте провайдер в точку входа приложения:

```tsx
// src/main.tsx
import bridge from "@vkma.dev/bridge";
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@vkontakte/vkui/dist/vkui.css";

// Сообщаем хосту, что приложение готово.
void bridge.send("VKWebAppInit");

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <VKBridgeConfigProvider>
            <App />
        </VKBridgeConfigProvider>
    </StrictMode>,
);
```

Провайдер уже включает `ConfigProvider`, `AdaptivityProvider` и `AppRoot` с `mode="full"`. Добавлять их повторно для настройки корня приложения не нужно. Вызов `VKWebAppInit` остаётся в коде приложения, провайдер не отправляет его за вас.

## Как выбрать способ подключения

| Задача                                                                        | Что использовать                             |
| ----------------------------------------------------------------------------- | -------------------------------------------- |
| Подключить VKUI к настройкам хоста                                            | `VKBridgeConfigProvider`, как в примере выше |
| Задать свою тему или другие настройки `ConfigProvider`                        | [Пропсы провайдера](/vkui-bridge/provider/)  |
| Самостоятельно настроить `AppRoot` или использовать данные хоста в компоненте | [Хуки](/vkui-bridge/hooks/)                  |

Провайдер и хуки используют экземпляр `@vkma.dev/bridge` по умолчанию. Передать отдельный экземпляр через пропсы нельзя.

## Совместимость

Правила обработки темы, отступов и адаптивности соответствуют [`@vkontakte/vk-bridge-react`](https://www.npmjs.com/package/@vkontakte/vk-bridge-react), но данные поступают через `@vkma.dev/bridge`.

## Дальше

- [Настройки провайдера](/vkui-bridge/provider/)
- [Хуки и их возвращаемые значения](/vkui-bridge/hooks/)
- [Скилл для настройки VKUI через Bridge](/mcp/#vkma-vkui-bridge)

## Ссылки

- [npm: @vkma.dev/vkui-bridge](https://www.npmjs.com/package/@vkma.dev/vkui-bridge)

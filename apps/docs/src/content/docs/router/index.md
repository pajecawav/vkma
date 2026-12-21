---
title: "Навигация VK Mini Apps"
description: "Подключение роутера, объявление панелей и настройка возврата внутри VK."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/router` связывает [TanStack Router](https://tanstack.com/router) с панелями VKUI и навигацией хоста VK. Используйте его для переходов между экранами, глубоких ссылок, модальных окон и системного возврата.

Для нового проекта проще выбрать [пресет `router`](/create-app/). Ниже показано подключение к существующему React-приложению.

## Установка

```sh
npm install @vkma.dev/router @tanstack/react-router @vkma.dev/bridge @vkma.dev/vkui-bridge @vkontakte/vkui
# или: pnpm add / yarn add / bun add
```

Пример использует React 18 или 19, VKUI 8 и мост `@vkma.dev/bridge`.

## Панели и роутер

Создайте `src/app.tsx` с двумя экранами. `View` объединяет панели, между которыми пользователь перемещается с историей возвратов:

```tsx
// src/app.tsx
import { createRouter } from "@tanstack/react-router";
import {
    createApp,
    createVkHistory,
    defineView,
    NotFound,
    useNavigator,
    usePanelParams,
} from "@vkma.dev/router/preset";
import { Button, PanelHeader, PanelHeaderBack } from "@vkontakte/vkui";
import type { ReactElement } from "react";

const mainView = defineView("main");
export const homePanel = mainView.panel("index", { component: HomePanel });
export const itemPanel = mainView.panel("item/$id", { component: ItemPanel });

const app = createApp({ views: [mainView] });

export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks,
    history: createVkHistory().history,
    defaultNotFoundComponent: NotFound,
});

function HomePanel(): ReactElement {
    const navigator = useNavigator();
    return (
        <>
            <PanelHeader>Главная</PanelHeader>
            <Button onClick={() => void navigator.push(itemPanel, { id: "1" })}>
                Открыть запись
            </Button>
        </>
    );
}

function ItemPanel(): ReactElement {
    const { id } = usePanelParams(itemPanel);
    const navigator = useNavigator();
    return (
        <PanelHeader before={<PanelHeaderBack onClick={() => navigator.back()} />}>
            Запись {id}
        </PanelHeader>
    );
}
```

Путь `"index"` соответствует `/`, а `"item/$id"` создаёт параметр `id`. Передача `itemPanel` в `navigator.push` позволяет TypeScript проверить параметры перехода.

## Подключение приложения

```tsx
// src/main.tsx
import { RouterProvider } from "@tanstack/react-router";
import bridge from "@vkma.dev/bridge";
import { createBridgeSync, createSwipeBackManager } from "@vkma.dev/router";
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";
import { createRoot } from "react-dom/client";
import { router } from "./app";
import "@vkontakte/vkui/dist/vkui.css";

void bridge.send("VKWebAppInit");
createBridgeSync({ history: router.history, bridge });
createSwipeBackManager({ history: router.history, bridge });

createRoot(document.getElementById("root")!).render(
    <VKBridgeConfigProvider>
        <RouterProvider router={router} />
    </VKBridgeConfigProvider>,
);
```

Откройте приложение внутри VK и проверьте переход на запись и возврат. По умолчанию адрес экрана записывается в hash, например `#/item/1`. Другие режимы описаны в разделе [«История и хост»](/router/history/).

## Дальше

- [Подключить скиллы роутера в Codex и OpenCode](/mcp/#vkma-router)
- [Основные понятия и выбор импортов](/router/concepts/)
- [Панели, данные и ссылки](/router/views-and-panels/)
- [Модальные окна и popout](/router/modals-and-popouts/)
- [История и хост](/router/history/)
- [Миграция с vk-mini-apps-router](/router/migration/)

## Ссылки

- [npm: @vkma.dev/router](https://www.npmjs.com/package/@vkma.dev/router)

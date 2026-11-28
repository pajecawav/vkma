---
title: "@vkma.dev/router — роутер VK Mini Apps на TanStack"
description: "Роутер VK Mini Apps на TanStack Router: View, панели, модальные окна и popout как URL."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/router` — роутер для VK Mini Apps поверх [TanStack Router](https://tanstack.com/router). `View`, панели, модальные окна и popout управляются URL и рендерятся хостами VKUI: типизированные ссылки на панели вместо строковых id, синхронизация с VK-историей и хостом (`VKWebAppSetLocation`, `VKWebAppChangeFragment`), управление жестом «назад» (swipe-back).

`View` здесь то же, что в VKUI: группа панелей с общей историей «назад». В роутере `View` объявляется через `defineView`.

```sh
npm install @vkma.dev/router @tanstack/react-router
# или: pnpm add / yarn add / bun add
# peers: @tanstack/react-router ^1.170, @vkontakte/vkui ^8 (опционально), react ^18 | ^19
```

## Объявление View

```tsx
// panels/profile/profile.panel.ts — единственное место, где пишется ключ "profile"
import { defineView } from "@vkma.dev/router/preset";

export const profileView = defineView("profile");

// "index" владеет "/", "$id" объявляет типизированный параметр пути
export const profilePanel = profileView.panel("index", {}, () => import("./profile.ui"));
export const profileSettingsPanel = profileView.panel(
    "settings",
    {
        // loader выполняется до показа панели; результат читается через usePanelLoaderData(profilePanel)
        loader: async () => ({ user: await bridge.send("VKWebAppGetUserInfo") }),
    },
    () => import("./profile.ui"),
);
```

## Приложение и роутер

```tsx
import { createRouter } from "@tanstack/react-router";
// app.tsx, дерево приложения + роутер
import { createApp, AppRootShell } from "@vkma.dev/router/preset";

export const app = createApp({
    root: AppRootShell, // или своя оболочка (Epic/Tabbar, SplitCol sidebar…)
    views: [profileView /* … */],
    modals: {/* keyed entries */},
    popouts: {/* keyed entries */},
});

export const router = createRouter({
    routeTree: app.routeTree,
    history: createVkHistory({ mode: "hash" }).history, // или "hash-param"
    defaultNotFoundComponent: NotFound,
});

declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
```

## VK-история

Два режима (по умолчанию `"hash"`): хэш и есть локация (`#/item/7`) или `hash-param` (`#?path=…`, чужие hash-параметры сохраняются, `location.search` не трогается). Глубокие ссылки, написанные в другом режиме, тоже разрешаются. Режим `"browser"` — история TanStack по умолчанию.

## Дальше

- [Концепции](/router/concepts/) — навигация по URL, слои пакета, хуки данных во время анимации «назад».
- [View и панели](/router/views-and-panels/) — `defineView`, порядок анимаций, функции загрузки.
- [Модальные окна и popout](/router/modals-and-popouts/) — оверлеи как маршруты.
- [История и хост](/router/history/) — режимы URL, `VKWebAppSetLocation`, swipe-back.
- [Миграция с vk-mini-apps-router](/router/migration/) — соответствие API.

## Ссылки

- [npm: @vkma.dev/router](https://www.npmjs.com/package/@vkma.dev/router)

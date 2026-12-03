---
title: "View и панели: defineView и типизированные ссылки"
description: "defineView и definePanel: типизированные ссылки, порядок анимаций и владение «/»."
sidebar:
    order: 2
    label: "View и панели"
---

Объявите `View`, затем добавьте панели через его метод `panel`. Сохраняйте возвращённые объекты, чтобы использовать их в переходах и хуках данных.

## Файл объявления View

```tsx
// src/panels/plans/plans.panel.tsx
import { defineView } from "@vkma.dev/router/preset";

export const plansView = defineView("plans");

export const plansPanel = plansView.panel(
    "index",
    {
        loader: async () => ({ ready: true }),
        staleTime: 30_000,
    },
    () => import("./plans.ui"),
);

export const meetingPanel = plansView.panel(
    "meeting/$id",
    { loader: async () => ({ title: "Встреча" }) },
    () => import("./meeting.ui"),
);
```

Первый аргумент `panel` задаёт путь, второй содержит опции маршрута, третий загружает компонент по требованию. Файл компонента должен экспортировать его по умолчанию.

Объявляйте панели в порядке переходов, например сначала список, затем детали. VKUI использует этот порядок для направления анимации.

Храните объявления в `<view>.panel.tsx`, компоненты в `<name>.ui.tsx`. Компоненты импортируют свои панели из файла объявления, а не из `app.tsx`. Для компонентов указывайте возвращаемый тип `ReactElement`, чтобы избежать ошибок циклического вывода типов.

## Типы из опций

Типы `params`, `search` и `loaderData` выводятся из опций панели:

| Опция                      | Данные                       |
| -------------------------- | ---------------------------- |
| Сегмент `$id` в пути       | `params.id` с типом `string` |
| Результат `validateSearch` | Тип search-параметров        |
| Результат `loader`         | Тип данных загрузчика        |

Путь `"index"` соответствует `/`. Все пути панелей должны быть уникальны во всём приложении. Если один `View` уже содержит `index`, используйте для начальных панелей остальных View разные пути, например `invitations` и `profile`.

## Приложение

```tsx
// src/app.tsx
import { createRouter } from "@tanstack/react-router";
import { createApp, createVkHistory, NotFound } from "@vkma.dev/router/preset";
import { plansView } from "./panels/plans/plans.panel";

export const app = createApp({
    views: [plansView],
});

export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks,
    history: createVkHistory({ mode: "hash" }).history,
    defaultNotFoundComponent: NotFound,
});
```

По умолчанию приложение использует `AppRootShell`. Для собственной оболочки с вкладками передайте компонент в `root`:

```tsx
import {
    type AppHandle,
    Modals,
    NotFound,
    Popouts,
    useActiveStory,
    useInflate,
    VkView,
} from "@vkma.dev/router/preset";
import { Epic } from "@vkontakte/vkui";

export function AppShell({ app }: { app: AppHandle }) {
    useInflate(app);
    const activeStory = useActiveStory(app);
    if (activeStory === null) return <NotFound />;

    return (
        <>
            <Epic activeStory={activeStory}>
                {Object.entries(app.views).map(([key, view]) => (
                    <VkView key={key} view={view} nav={key} />
                ))}
            </Epic>
            <Modals entries={app.modals} />
            <Popouts entries={app.popouts} />
        </>
    );
}
```

Добавьте в `Epic` свой `tabbar` и переходы между View. Передавайте `nav`, совпадающий с ключом `View`, как в примере. При неизвестном адресе показывайте `NotFound`, а не первую вкладку.

## Данные и навигация в панели

```tsx
// src/panels/plans/meeting.ui.tsx
import { useNavigator, usePanelLoaderData, usePanelParams } from "@vkma.dev/router/preset";
import { PanelHeader, PanelHeaderBack } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { meetingPanel } from "./plans.panel";

export default function MeetingPanel(): ReactElement {
    const { id } = usePanelParams(meetingPanel);
    const data = usePanelLoaderData(meetingPanel);
    const navigator = useNavigator();

    return (
        <PanelHeader before={<PanelHeaderBack onClick={() => navigator.back()} />}>
            {data?.title ?? "Встреча"} {id}
        </PanelHeader>
    );
}
```

Передавайте хукам саму ссылку на панель. Для search-параметров используйте `usePanelSearch(meetingPanel)`, если у маршрута задан `validateSearch`. До получения данных загрузчик может возвращать `undefined`, учитывайте это при рендере.

Для перехода из обработчика вызовите `navigator.push(meetingPanel, { id: "1" })`. Для замены текущей записи используйте `replace` с теми же аргументами.

Ссылки из любых компонентов идут через `createVkLink`:

```tsx
import { createVkLink } from "@vkma.dev/router/preset";
import { CellButton } from "@vkontakte/vkui";
import { meetingPanel } from "./plans.panel";

const CellButtonLink = createVkLink(CellButton);

<CellButtonLink page={meetingPanel} params={{ id: "1" }}>
    Открыть
</CellButtonLink>;
```

`preload="intent"` по умолчанию: модуль и данные загрузчика подгружаются на hover/focus/touchstart, ещё до нажатия. Оверлеи описаны в [модальных окнах и popout](/router/modals-and-popouts/), режимы URL в [истории](/router/history/).

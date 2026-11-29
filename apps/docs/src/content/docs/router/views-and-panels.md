---
title: "View и панели: defineView и типизированные ссылки"
description: "defineView и definePanel: типизированные ссылки, порядок анимаций и владение «/»."
sidebar:
    order: 2
    label: "View и панели"
---

Панель объявляется один раз и становится типизированной ссылкой на панель: по ней `navigate` проверяет params, а хуки выводят типы search и loaderData. Строковые id не нужны.

## Файл объявления View

```tsx
// panels/plans/plans.panel.tsx — единственное место, где написан ключ "plans"
import { defineView } from "@vkma.dev/router/preset";

export const plansView = defineView("plans");

export const plansPanel = plansView.panel(
    "index",
    {
        validateSearch: (search: Record<string, unknown>): PlansSearch => ({/* … */}),
        loader: async () => ({ ready: true }),
        staleTime: 30_000,
    },
    () => import("./plans.ui"),
);

export const meetingPanel = plansView.panel("meeting/$id", {/* … */}, () => import("./meeting.ui"));
```

`defineView("plans")` объявляет `View`. Это единственное место, где написан его ключ. `plansView.panel(path, options, lazy?)` — тот же `definePanel`, привязанный к этому `View`. Вызов создаёт определение панели и регистрирует его в порядке вызова.

Порядок объявления — это порядок JSX-детей VKUI `View`, то есть направление анимации при `push` и `pop`. Объявляй панели в логике навигации: `index`, потом `meeting/$id`. Переход между ними анимируется вперёд.

Три правила для файлов `View`:

- `panels/<view>/<view>.panel.ts(x)` — файл объявления `View`; имя файла ставит его раньше файлов страниц при сортировке, это нужно для проверки типов.
- `<name>.ui.tsx` — компоненты страниц; компонент — default export с аннотацией: `export default function PlansPanel(): ReactElement`.
- Модальные окна панели — `lazy(() => import("./edit.ui"))` внутри опций панели; модуль тоже экспортирует компонент по умолчанию.

Модули страниц импортируют файл объявления `View` (не `app.tsx`), поэтому циклических зависимостей не возникает. Повтор ключа `View` или пути панели выводит ошибку в консоль в режиме разработки.

## Типы из опций

Типы `params`, `search` и `loaderData` выводятся из опций панели:

- сегменты `$param` в пути → тип `params` (`"meeting/$id"` → `{ id: string }`);
- возврат `validateSearch` → тип search;
- возврат `loader` → тип loaderData.

Путь `"index"` владеет `/`. Пути панелей глобальны: два `View` с `index` конфликтуют (маршрутизатор выберет произвольный), `createApp` выведет ошибку в консоль на дубликаты. Домашняя панель каждого следующего `View` получает свой сегмент: `plans`, `invitations`, `profile`.

## Приложение

```tsx
import { createApp, createVkHistory, NotFound } from "@vkma.dev/router/preset";

export const app = createApp({
    root: AppShell, // или готовый AppRootShell
    views: [plansView, invitationsView, profileView],
    modals: { settings: SettingsModal },
    popouts: { reset: ResetPopout },
});

export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks,
    history: createVkHistory({ mode: "hash" }).history,
    defaultNotFoundComponent: NotFound,
});
```

`root` получает `{ app }` плюс данные текущего маршрута. `AppRootShell` по умолчанию сам собирает оболочку; свою оболочку с Epic/Tabbar соберите из деталей:

```tsx
export function AppShell({ app }: { app: AppHandle }) {
    useInflate(app);                        // восстановление цепочки панелей по глубокой ссылке
    const activeStory = useActiveStory(app);
    return (
        <>
            <Epic activeStory={activeStory} tabbar={/* … */}>
                {Object.values(app.views).map(view => (
                    <VkView key={view.id} view={view} nav={storyKeyOf(view.id)} />
                ))}
            </Epic>
            <Modals entries={app.modals} />
            <Popouts entries={app.popouts} />
        </>
    );
}
```

Передавайте `nav` явно: Epic ищет детей по `getNavId` в пропсах элемента, а внутреннее значение `VkView` по умолчанию недостижимо для этой проверки. Значение — ключ `View`, тот же, что возвращает `useActiveStory`, поэтому сравнение `activeStory === tab.id` работает на пользовательских ключах.

## Данные и навигация в панели

```tsx
export default function MeetingPanel(): ReactElement {
    const { id } = usePanelParams(meetingPanel);
    const search = usePanelSearch(meetingPanel);
    const data = usePanelLoaderData(plansPanel);
    const navigator = useNavigator();

    return (
        <PanelHeader before={<PanelHeaderBack onClick={() => navigator.back()} />} />
        // …
    );
}
```

Передавайте хукам саму ссылку на панель. Типы params/search/loaderData выводятся автоматически. Хуки не бросают ошибку во время анимации «назад» (см. [концепции](/router/concepts/)).

Ссылки из любых компонентов идут через `createVkLink`:

```tsx
const CellButtonLink = createVkLink(CellButton);

<CellButtonLink page={meetingPanel} params={{ id: "1" }}>
    Открыть
</CellButtonLink>;
```

`preload="intent"` по умолчанию: модуль и данные загрузчика подгружаются на hover/focus/touchstart, ещё до нажатия. Оверлеи описаны в [модальных окнах и popout](/router/modals-and-popouts/), режимы URL в [истории](/router/history/).

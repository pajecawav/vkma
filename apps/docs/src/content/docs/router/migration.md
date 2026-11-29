---
title: "Миграция с vk-mini-apps-router на @vkma.dev/router"
description: "Перенос приложения с @vkontakte/vk-mini-apps-router: соответствие API и правила."
sidebar:
    order: 5
    label: "Миграция"
---

Новый роутер умеет всё то же самое, что и старый `@vkontakte/vk-mini-apps-router`, но API другой: маршруты TanStack, описанные в коде, типизированная навигация по зарегистрированному дереву, VKUI рендерится хостами пакета. Дальше — соответствие по частям.

## Установка и настройка

```ts
// старый
import { createHashRouter, RouterProvider } from "@vkontakte/vk-mini-apps-router";
const router = createHashRouter(routes);

// новый
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { createApp, createVkHistory, NotFound } from "@vkma.dev/router/preset";

const app = createApp({
    views: {
        main: {
            panels: {
                index: { path: "/", component: HomePanel },
                list: { path: "/list", component: ListPanel },
            },
        },
    },
});

const router = createRouter({
    routeTree: app.routeTree,
    history: createVkHistory(),
    defaultNotFoundComponent: NotFound,
});
```

`createVkHistory()` заменяет все три старые фабрики:

```ts
createVkHistory(); // = старый createHashRouter (#/path, по умолчанию)
createVkHistory({ mode: "hash-param" }); // = старый createHashParamRouter (#?path=…)
// старый createBrowserRouter = история TanStack по умолчанию (опусти history)
```

Оба режима hash разрешают глубокие ссылки, записанные в другом режиме: старые ссылки продолжают работать.

Запись `views: Record<string, ViewOptions>` объектом выше — для маленьких приложений: она даёт типизированную карту `app.panels`. Для настоящих приложений рекомендуется объявлять панели через `defineView`, см. [View и панели](/router/views-and-panels/).

## Конфиг маршрутов и функции описания

```ts
// старый: плоские объекты с метаданными view/panel
const routes = [{ path: "/", panel: "home", view: "main" }, /* … */];

// новый: дерево и есть конфиг; порядок панелей = поток навигации
// (порядок панелей задаёт направление анимации VKUI)
createApp({
    views: {
        main: {
            panels: {
                index: { component: HomePanel },          // путь "/"
                list: { path: "/list", component: ListPanel },
                item: { path: "/item/$id", component: Item, lazy: routeId => import(/* … */) },
            },
        },
    },
});
```

Опции TanStack (`loader`, `beforeLoad`, `validateSearch`, …) проходят в каждый узел нетронутыми.

## Навигация

```ts
// старый
const routeNavigator = useRouteNavigator();
routeNavigator.push({ panel: "persik", params: { id } });
routeNavigator.back();

// новый (типизирован зарегистрированным деревом)
const navigator = useNavigator();
navigator.push({ to: "/item/$id", params: { id } });
navigator.back(); // также backToFirst(), replace()
```

## Модальные окна

```ts
// старый: id модальных окон в конфиге, showModal пишет history.state
createModal("persik_modal", "/persik_modal");
routeNavigator.showModal("persik_modal");
routeNavigator.hideModal();

// новый: модальные окна — дочерние маршруты панели; окна одной цепочки — соседние маршруты.
// Переход к модальному окну при открытом другом заменяет запись;
// хост закрывает предыдущее окно до открытия нового.
createPanel("/item/$id", { component: Item, modals: { details: DetailsModal } });
navigator.showModal({ to: "/item/$id/details", params: { id } });
navigator.hideModal();
```

Глубокие ссылки в пути модальных окон работают; глобальные модальные окна `?modal=<id>` открываются с любой панели через `navigator.showGlobalModal(id)` (URL маскируется обратно к пути панели). Подробности в [модальных окнах и popout](/router/modals-and-popouts/).

## Popout

```ts
// старый: React-элементы через навигатор
routeNavigator.showPopout(<Alert onClose={() => routeNavigator.hidePopout()} />);

// новый: id + сериализуемые props в history.state, компоненты в реестре
// (back закрывает popout, props восстанавливаются на back/forward)
createApp({ popouts: { confirm: ConfirmAlert } });
navigator.showPopout("confirm", { itemId: 42 });
navigator.hidePopout();
```

Компонент popout получает `onClose` от хоста. Передайте его в `onClosed` своего VKUI-компонента.

## Хуки

| Старый                                         | Новый                                                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `useParams({ panel: id })`                     | `usePanelParams(panelHandle.routeId)` (не бросает ошибку во время анимации «назад»)                                                         |
| `useSearchParams`                              | `usePanelSearch` / TanStack `useSearch` + `validateSearch`                                                                                  |
| `useMetaParams`                                | `location.state` (`useRouterState`)                                                                                                         |
| `useActiveVkuiLocation` / `useGetPanelForView` | не нужны — `VkView` ведёт VKUI напрямую; позиция через VKUI `useNavId`                                                                      |
| `useFirstPageCheck`                            | `!router.history.canGoBack()`                                                                                                               |
| `useHistoryManager`                            | внутренняя функция; напишите нам, если она вам нужна                                                                                        |
| `useBlocker` / `routeNavigator.block`          | `navigator.block(onLeave)` — колбэк получает `{ currentLocation, nextLocation, action }` (back/forward/go = POP); или TanStack `useBlocker` |
| `useEnableSwipeBack`                           | `useEnableSwipeBack(enabled, panelRef)` — настройка для одной панели; полный отказ `createSwipeBackManager({ enabled: false })`             |
| `RouterLink`                                   | TanStack `Link` (импорт из `@tanstack/react-router`)                                                                                        |

## Глубокие ссылки и inflate

Глубокая ссылка восстанавливает точный экран, включая модальные окна. При старте не на первой панели поток панелей до неё проигрывается автоматически (заменяет старый параметр `hierarchy` и параметр запроса `inflate`). Отключай через `createApp({ inflate: false })`.

## Что не перенесено

- Маршрутизация `Root`/`Epic` с мульти-сториями: рендер `VkView` на каждую историю внутри собственного `Epic` (объявления через `defineView` и так работают на уровне `View`).
- Пропсы `interval`/`throttled` у RouterProvider: не нужны, панели остаются смонтированными во время переходов в модели статических детей.

История и жест «назад» (swipe-back) описаны в [истории и хосте](/router/history/).

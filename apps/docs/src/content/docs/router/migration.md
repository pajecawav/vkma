---
title: "Миграция с vk-mini-apps-router"
description: "Перенос маршрутов, переходов, окон и хуков данных."
sidebar:
    order: 5
    label: "Миграция"
---

`@vkma.dev/router` не является совместимой заменой `@vkontakte/vk-mini-apps-router`. Переносите приложение по частям: сначала маршруты и панели, затем переходы, окна и связь с хостом.

## Маршруты и настройка

1. Установите зависимости из [руководства по подключению](/router/).
2. Объявите View через `defineView`, панели через `view.panel`.
3. Создайте `createApp`, передайте его `routeTree` и `routeMasks` в `createRouter` из TanStack.
4. Замените `RouterProvider` на компонент из `@tanstack/react-router`.
5. Подключите синхронизацию с мостом и управление жестом возврата.

Вместо плоского списка с полями `view` и `panel` объявите панели внутри View:

```tsx
import { defineView } from "@vkma.dev/router/preset";
import { HomePanel, ItemPanel } from "./screens";

export const mainView = defineView("main");
export const homePanel = mainView.panel("index", { component: HomePanel });
export const itemPanel = mainView.panel("item/$id", { component: ItemPanel });
```

Для параметров пути используйте `$id`, а не `:id`. Все пути панелей должны быть уникальны во всём приложении. Порядок объявления определяет направление анимации VKUI.

| Старая фабрика          | Новая настройка `createRouter`                             |
| ----------------------- | ---------------------------------------------------------- |
| `createHashRouter`      | `history: createVkHistory().history`                       |
| `createHashParamRouter` | `history: createVkHistory({ mode: "hash-param" }).history` |
| `createBrowserRouter`   | Не передавайте `history`                                   |

Оба hash-режима читают ссылки другого hash-формата. Для обычной истории браузера настройте сервер так, чтобы вложенные адреса возвращали приложение.

## Переходы и ссылки

В компонентах используйте `useNavigator()` из `@vkma.dev/router/preset`. Вместо объекта с именем панели передавайте объявленную панель:

```ts
const navigator = useNavigator();
void navigator.push(itemPanel, { id: "1" });
navigator.back();
```

Для замены текущей записи используйте `replace`. Для возврата к началу истории доступен `backToFirst`.

Вместо `RouterLink` создайте ссылку через `createVkLink(Component)` и передайте `page={itemPanel}` с параметрами. Пример есть на странице [панелей](/router/views-and-panels/).

Строковые пути и TanStack `Link` доступны, но в дереве `createApp` не проверяют параметры так же, как ссылки на объявленные панели.

## Модальные окна и popout

Объявите модальные окна в `modals` панели, а глобальные окна через `defineGlobalModal`. Компонент окна должен использовать `ModalPageSurface` или `ModalCardSurface`.

```ts
void navigator.showModal(itemPanel.modals.details, { params: { id: "1" } });
navigator.hideModal();
```

Этот пример предполагает, что у `itemPanel` объявлено окно `details`. Передайте `app.routeMasks` в `createRouter`, чтобы открытие окна оставляло адрес панели в строке браузера.

Popout больше не передаётся навигатору как React-элемент. Зарегистрируйте компонент в `popouts` панели или приложения и передавайте только сериализуемые данные:

```ts
navigator.showPopout(itemPanel.popouts.confirm, { itemId: "1" });
navigator.hidePopout();
```

Компонент получает `onClose` от роутера. Для `Alert` VKUI 8 передайте его в `onClosed`, чтобы удалить окно после анимации. Полные объявления и примеры приведены в разделе [окон и popout](/router/modals-and-popouts/).

## Хуки

| Старый API                                     | Замена                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| `useParams({ panel: id })`                     | `usePanelParams(panelHandle)`                                                        |
| `useSearchParams`                              | `usePanelSearch(panelHandle)` и `validateSearch` в объявлении панели                 |
| `useMetaParams`                                | `location.state` через `useRouterState`                                              |
| `useActiveVkuiLocation` / `useGetPanelForView` | Для рендера используйте `VkView`; активный View доступен через `useActiveStory(app)` |
| `useFirstPageCheck`                            | `!router.history.canGoBack()`                                                        |
| `useBlocker` / `routeNavigator.block`          | `navigator.block(callback)` или TanStack `useBlocker`                                |
| `useEnableSwipeBack`                           | `useEnableSwipeBack(enabled, panelHandle)` — только жест между панелями VKUI         |

В панелях используйте хуки данных пакета, а не соответствующие хуки TanStack напрямую. Они сохраняют последние данные уходящей панели во время анимации возврата.

## Глубокие ссылки и оболочка

Готовый `AppRootShell` восстанавливает историю предшествующих панелей при открытии глубокой ссылки. Для отключения передайте `inflate: false` в `createApp`. В собственной оболочке эту работу выполняет `useInflate`.

Для приложения с несколькими вкладками соберите собственный `Epic` с `VkView` для каждого View. Пример есть в разделе [панелей](/router/views-and-panels/).

Пропсы `interval` и `throttled` старого `RouterProvider` не переносятся. Перед выпуском проверьте переходы, глубокие ссылки, возврат из окон и системный жест на целевых устройствах.

## Обновление с router 0.2

- `useEnableSwipeBack` теперь управляет только жестом между панелями VKUI. Для переопределения нативного выхода используйте `swipeBack.setOverride` у менеджера, созданного через `createSwipeBackManager`. Настройка описана в [истории и хосте](/router/history/).
- Route id индексной панели меняется с `/view:<view>/` на `/view:<view>/index`; id локальных модалок получают тот же префикс обёртки. Типизированные handles обновляются автоматически. Замените строковые route id в хуках данных ссылкой на панель. URL и глубокие ссылки на модалки не меняются.

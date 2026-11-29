---
title: "Модальные окна и popout: оверлеи как маршруты"
description: "Оверлеи как маршруты: showModal, useModalProps и порядок открытия и закрытия."
sidebar:
    order: 3
    label: "Модальные окна и popout"
---

Модальное окно — не команда поверх истории, а дочерний маршрут своей панели. Открытое модальное окно видно в URL, переживает перезагрузку, закрывается системным «назад» и восстанавливается глубокой ссылкой.

## Объявление

Модальные окна объявляются в опциях панели, которой они принадлежат:

```tsx
export const meetingPanel = plansView.panel(
    "meeting/$id",
    {
        modals: {
            edit: lazy(() => import("./edit.ui")),
            share: lazy(() => import("./share.ui")),
            attendees: {
                component: lazy(() => import("./attendees.ui")),
                modals: { invite: lazy(() => import("./invite.ui")) }, // вложенные
            },
        },
        popouts: { delete: DeleteMeetingPopout },
    },
    () => import("./meeting.ui"),
);
```

Запись `{ component, modals }` делает вложенные модальные окна дочерними маршрутами самого модального окна. Объявление рекурсивно. Окна одной цепочки — соседние маршруты панели.

Передайте `routeMasks` в роутер, иначе открытие модального окна запишет его путь в адресную строку:

```ts
export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks, // маски: URL остаётся на панели
    // …
});
```

## Компонент модального окна

Хост владеет навигацией и порядком открытия и закрытия; компонент рендерит собственную поверхность:

```tsx
import { ModalCardSurface, useModalProps, useNavigator } from "@vkma.dev/router/preset";

export default function ShareMeetingCard(): ReactElement {
    const { note } = useModalProps<{ note?: string }>() ?? {};
    const navigator = useNavigator();

    return (
        <ModalCardSurface
            title="Поделиться встречей"
            description={note ?? "Выберите получателя"}
            actions={/* … */}
        />
    );
}
```

`ModalPageSurface` и `ModalCardSurface` принимают заголовок, размер и оформление обычными пропсами. Содержимое модального окна контекстуально, а не декларативно. Панельные хуки (`usePanelParams(meetingPanel)`) работают и внутри модального окна: оно читает параметры панели-владельца.

## Открытие и пропсы

```tsx
const navigator = useNavigator();

void navigator.showModal({ to: "/meeting/$id/edit", params: { id }, props: { note: "…" } });
navigator.hideModal();
```

`props` должны быть сериализуемыми (structured clone): они передаются в `history.state` и читаются через `useModalProps()`. Пропсы переживают перезагрузку и back/forward. Уходящее модальное окно удерживает последние пропсы, пока анимируется наружу.

Глобальное модальное окно открывается с любой панели и адресуется через `?modal=<id>`:

```tsx
void navigator.showGlobalModal("create", { props: { prefill: "…" } });
```

Объявите его в `createApp({ modals: { create: CreateMeetingModal } })`. URL маскируется обратно до пути панели, поэтому глубокая ссылка `?modal=create` тоже работает. `hideModal()` на первой записи истории (модальное окно по глубокой ссылке) заменяет запись на панель.

## Порядок открытия и закрытия

Два правила, которые хост гарантирует:

- **Соседние окна заменяют запись.** Переход от одного модального окна к другому в пределах одной панели делает replace. Стека модальных окон нет, «назад» возвращает на панель (как в старом роутере).
- **Вложенные добавляют запись.** Цель, путь которой начинается с `fullPath` открытого окна, добавляется в историю: back отматывает ровно один уровень перед показом родителя.

Каждая смена цели последовательна: предыдущее окно получает `open=false`, его `onClosed` завершает выход, и только потом цель получает `open=true`. Двух открытых окон не бывает. Смена цели во время выхода отменяет выход: VKUI разворачивает переход на лету.

Глубокая ссылка на вложенное модальное окно разворачивает всю цепочку предков, панель плюс каждый уровень снаружи внутрь, чтобы back шёл по естественному стеку.

## Popout

Popout — временный слой без маршрута: `ScreenSpinner`, `Alert`. Идентификатор и сериализуемые пропсы пишутся в `history.state`, компоненты берутся из реестров: сначала реестр текущей панели (`PanelOptions.popouts`), затем глобальный `createApp({ popouts })`. Конфликт id между ними — ошибка в консоли в режиме разработки.

```tsx
void navigator.showPopout("delete", { id: "m1" });
navigator.hidePopout();
```

Хост передаёт `onClose`. Передайте его в `onClosed` VKUI-компонента:

```tsx
export function DeleteMeetingPopout({ id, onClose }: { id?: string; onClose: () => void }) {
    return (
        <Alert
            onClosed={onClose}
            actions={[
                {
                    title: "Удалить",
                    action: () => {
                        /* … */ onClose();
                    },
                },
            ]}
        />
    );
}
```

Back закрывает popout, back/forward восстанавливает его пропсы. В history state пишутся только id и данные, никогда не React-элементы.

Режимы URL и синхронизация с хостом описаны в [истории](/router/history/).

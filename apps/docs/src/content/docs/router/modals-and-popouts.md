---
title: "Модальные окна и popout"
description: "Объявление окон, передача параметров, закрытие и поведение истории."
sidebar:
    order: 3
    label: "Модальные окна и popout"
---

Используйте модальное окно для экрана, который должен открываться по ссылке. Используйте popout для временного диалога, например подтверждения через `Alert`.

Модальные окна имеют маршруты, но при открытии из приложения видимый URL можно оставить на панели. Popout хранится только в истории браузера и не открывается по отдельной ссылке.

## Объявление

Добавьте окна в опции панели. Например, в файле объявления `plansView`:

```tsx
import { modalProps } from "@vkma.dev/router/preset";
import { lazy } from "react";
import { DeleteMeetingPopout } from "./delete.ui";

export const meetingPanel = plansView.panel(
    "meeting/$id",
    {
        modals: {
            edit: lazy(() => import("./edit.ui")),
            share: {
                component: lazy(() => import("./share.ui")),
                props: modalProps<{ note?: string }>(),
            },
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

Вложенный объект `modals` добавляет следующий уровень окон. `modalProps` описывает тип данных, которые можно передать при открытии. Он не задаёт значения по умолчанию.

Передайте `routeMasks` в роутер, иначе открытие модального окна запишет его путь в адресную строку:

```ts
export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks, // маски: URL остаётся на панели
    // …
});
```

## Компонент модального окна

В файле компонента используйте `ModalPageSurface` или `ModalCardSurface`. Они подключают закрытие и анимацию к роутеру:

```tsx
// src/panels/plans/share.ui.tsx
import { ModalCardSurface, useModalProps, useNavigator } from "@vkma.dev/router/preset";
import { Button } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { meetingPanel } from "./plans.panel";

export default function ShareMeetingCard(): ReactElement {
    const { note } = useModalProps(meetingPanel.modals.share) ?? {};
    const navigator = useNavigator();

    return (
        <ModalCardSurface
            title="Поделиться встречей"
            description={note ?? "Выберите получателя"}
            actions={<Button onClick={() => navigator.hideModal()}>Закрыть</Button>}
        />
    );
}
```

Заголовок, размер и оформление задаются пропсами выбранного компонента. Для доступа к параметрам панели внутри окна используйте `usePanelParams(meetingPanel)`.

## Открытие и пропсы

```tsx
const navigator = useNavigator();

void navigator.showModal(meetingPanel.modals.share, {
    params: { id: "1" },
    props: { note: "Выберите получателя" },
});
navigator.hideModal();
```

Передавайте в `props` данные, которые можно сохранить через structured clone. Функции и React-элементы не подходят. Эти данные доступны через `useModalProps` и сохраняются при перемещении по истории, но не передаются в скопированной ссылке. Уходящее окно сохраняет свои пропсы до завершения анимации закрытия.

Глобальное окно доступно с любой панели. Объявите его отдельно:

```tsx
// src/overlays.tsx
import { defineGlobalModal, ModalPageSurface } from "@vkma.dev/router/preset";
import type { ReactElement } from "react";

function SettingsModal(): ReactElement {
    return <ModalPageSurface>Настройки</ModalPageSurface>;
}

export const settingsModal = defineGlobalModal("settings", { component: SettingsModal });
```

Добавьте `settingsModal` в `createApp({ views: [plansView], modals: { settings: settingsModal } })` и открывайте через `navigator.showGlobalModal(settingsModal)`. Для прямого открытия по ссылке используйте `?modal=settings`.

`hideModal()` возвращает на один уровень истории: из вложенного окна — к родительскому, из обычного — на панель. Если окно открыто по глубокой ссылке на первой записи истории и история не восстановлена, роутер заменяет текущую запись панелью. Пока поверх окна открыт popout, сначала закройте его.

## Порядок открытия и закрытия

| Переход                             | Что делает возврат                             |
| ----------------------------------- | ---------------------------------------------- |
| Между соседними окнами одной панели | Возвращает на панель, предыдущее окно заменено |
| Из родительского окна во вложенное  | Возвращает к родительскому окну                |

Новое окно открывается после закрытия предыдущего. Не управляйте `open`, `onClose` и `onClosed` у `ModalPageSurface` или `ModalCardSurface` самостоятельно.

## Popout

Объявите компонент popout в `popouts` панели или приложения. Для примера выше доступна типизированная ссылка `meetingPanel.popouts.delete`:

```tsx
navigator.showPopout(meetingPanel.popouts.delete, { id: "1" });
navigator.hidePopout();
```

Роутер передаёт компоненту функцию `onClose` для удаления popout. В `Alert` VKUI 8 передайте её в `onClosed`, чтобы дождаться анимации закрытия:

```tsx
// src/panels/plans/delete.ui.tsx
import { Alert } from "@vkontakte/vkui";
import type { ReactElement } from "react";

export function DeleteMeetingPopout({
    id,
    onClose,
}: {
    id: string;
    onClose: () => void;
}): ReactElement {
    return (
        <Alert
            title={`Встреча ${id}`}
            onClosed={onClose}
            actions={[{ title: "Отмена", mode: "cancel" }]}
        />
    );
}
```

Возврат закрывает popout. Пропсы должны быть сериализуемыми. Если popout с таким именем есть и у панели, и у приложения, используйте разные имена, чтобы избежать конфликта.

При старте на первой записи истории включённый inflate восстанавливает под popout тот же экран без popout. Первый возврат закрывает только popout, даже на первой панели. Если под ним модальное окно, его пропсы и адрес сохраняются; следующие возвраты проходят обычную цепочку модалок. Уже существующая история возвратов не меняется. `createApp({ inflate: false })` отключает и это восстановление.

Режимы URL и синхронизация с хостом описаны в [истории](/router/history/).

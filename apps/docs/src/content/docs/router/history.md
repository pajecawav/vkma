---
title: "История навигации и хост: режимы hash и жест «назад»"
description: "Режимы hash и hash-param, синхронизация через VKWebAppSetLocation и жест «назад» (swipe-back)."
sidebar:
    order: 4
    label: "История и хост"
---

Выберите формат адресов приложения, затем подключите синхронизацию с хостом и управление жестом возврата. Создавайте эти подключения один раз после создания роутера, а не при каждом рендере компонента.

## Режимы истории

`createVkHistory` возвращает объект с полем `history`. Именно это поле передаётся в `createRouter`:

```ts
import { createVkHistory } from "@vkma.dev/router";

const vkHistory = createVkHistory();
// В createRouter передайте history: vkHistory.history.
```

| Режим                | Пример адреса           | Как включить                              |
| -------------------- | ----------------------- | ----------------------------------------- |
| `hash`, по умолчанию | `#/meeting/7`           | `createVkHistory()`                       |
| `hash-param`         | `#?path=%2Fmeeting%2F7` | `createVkHistory({ mode: "hash-param" })` |
| История браузера     | `/meeting/7`            | Не передавайте `history` в `createRouter` |

`hash-param` сохраняет остальные параметры hash и не меняет `location.search`. Имя параметра `path` можно заменить через `pathParam`. Для обычной истории браузера сервер должен возвращать приложение и по вложенным адресам.

Оба hash-режима читают ссылки другого hash-формата, чтобы старые ссылки продолжали работать.

## Синхронизация с хостом

Для режима `hash`:

```ts
import bridge from "@vkma.dev/bridge";
import { createBridgeSync } from "@vkma.dev/router";
import { router } from "./app";

const sync = createBridgeSync({ history: router.history, bridge });
```

Приложение сообщает текущий адрес хосту через `VKWebAppSetLocation` и принимает изменения от хоста. Смена фрагмента хостом заменяет текущий экран, а не выполняет возврат.

Для `hash-param` сохраните и экспортируйте `vkHistory` из файла настройки роутера. Передайте его функции преобразования:

```ts
import bridge from "@vkma.dev/bridge";
import { createBridgeSync } from "@vkma.dev/router";
import { router, vkHistory } from "./app";

const sync = createBridgeSync({
    history: router.history,
    bridge,
    serializePayload: location =>
        vkHistory.serializePayload(`${location.pathname}${location.search}${location.hash}`),
    parsePayload: vkHistory.parsePayload,
});
```

Для отключения подписок вызовите `sync.destroy()`, например при удалении приложения со страницы.

## Swipe-back

Подключите управление жестом возврата:

```ts
import { createSwipeBackManager } from "@vkma.dev/router";

const swipeBack = createSwipeBackManager({ history: router.history, bridge });
```

Жест включён, пока в истории есть предыдущий экран, и выключен на первой записи. На первом экране системный возврат должен закрывать мини-приложение.

Чтобы отключить жест для всего приложения, передайте `enabled: false` вместе с `history` и `bridge`. При завершении работы вызовите `swipeBack.destroy()`.

## Настройка жеста для одной панели

```tsx
useEnableSwipeBack(false, panel);
```

Вызовите хук внутри компонента панели, например экрана рисования или перетаскивания. Передайте ссылку на эту панель вторым аргументом. Настройка действует только пока она активна.

Значение `true` включает жест даже на первой записи истории. В этом случае системный возврат может закрыть приложение.

Оверлеи поверх истории описаны в [модальных окнах и popout](/router/modals-and-popouts/).

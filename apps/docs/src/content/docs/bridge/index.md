---
title: "@vkma.dev/bridge — независимый VK Bridge"
description: "Независимый VK Bridge: классический API, таймауты на каждый send и встроенный журнал событий."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/bridge` — независимый VK Bridge для VK Mini Apps. Классический API (`send` / `subscribe` / `supportsAsync` / …), встроенный журнал событий, таймаут и отмену на каждый send и настраиваемая политика `request_id`.

Типы приходят из [`@vkma.dev/bridge-schema`](/bridge-schema/). Это каталог всех событий платформы как данные, с открытым интерфейсом для собственных событий.

```sh
npm install @vkma.dev/bridge
# или: pnpm add / yarn add / bun add
```

## Использование

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");

// каждый subscribe возвращает свою функцию отписки
const off = bridge.subscribe(event => {
    // event.detail.type / event.detail.data, каждое событие от хоста
});
```

Или создай изолированные экземпляры (свой журнал событий, своё состояние сопоставления ответов):

```ts
import { createVKBridge } from "@vkma.dev/bridge";

const bridge = createVKBridge("1.0.0", {
    // строка версии сообщается web-хосту
    requestId: { generator: sequence => `req-${sequence}` },
});
```

## Сверх классического API

Всё живёт на экземпляре, без лишних импортов:

```ts
// каждый исходящий send и входящее событие, всегда включены,
// буфер последних событий для опоздавших подписчиков
const off = bridge.onSend(event => log(event.name, event.payload));
const off2 = bridge.onEvent(event => log(event.name, event.ok));

// контроль на каждый send
await bridge.send("VKWebAppGetUserInfo", undefined, { timeout: 5000 });
await bridge.send("VKWebAppShowWallPostBox", props, { signal: controller.signal });

// политика request_id (по умолчанию: автоматическое добавление __vkma_<n>,
// именно на нём работает сопоставление ответов)
createVKBridge("1.0.0", { requestId: { inject: false } });
```

Импорта пакета достаточно, чтобы [devtools](/devtools/) видел трафик моста: настройка не нужна, подробности на странице [«Журнал событий»](/bridge/tap/).

## Типы и свои события

Все типы полезных нагрузок и три карты каталога реэкспортируются здесь. Чтобы добавить мосту свои события (или события прокси-бэкенда), расширь каталог через `declare module`: `send`, `subscribe` и все потребители типов подхватят изменения. Как это сделать и какие правила действуют, описано в разделе [«Расширение каталога»](/bridge-schema/extending/).

## Транспорты

Мост работает в web (iframe внутри хоста), Android WebView, iOS WebView и React Native; транспорт выбирается автоматически. Подробности на странице [«Методы и окружение»](/bridge/transports/).

## Дальше

- [События и подписки](/bridge/events/) — сопоставление ответов, ошибки, subscribe
- [Таймауты и отмена](/bridge/send-options/) — timeout, AbortSignal, повторы
- [Экземпляры и request_id](/bridge/instances/) — createVKBridge и изоляция
- [Журнал событий](/bridge/tap/) — onSend, onEvent и буфер последних событий
- [Методы и окружение](/bridge/transports/) — supportsAsync, isWebView, isIframe

## Ссылки

- [npm: @vkma.dev/bridge](https://www.npmjs.com/package/@vkma.dev/bridge)

---
title: "VK Bridge для мини-приложений ВКонтакте"
description: "Подключите независимый VK Bridge: примеры VKWebAppInit, получения данных пользователя и подписки на события, таймауты и отладка запросов."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/bridge` — независимая альтернатива [официальному `@vkontakte/vk-bridge`](https://github.com/VKCOM/vk-bridge). Пакет позволяет вызывать методы VK Bridge и получать события от хоста. Поддерживает знакомые методы `send`, `subscribe` и `supportsAsync`.

Установите его в проект мини-приложения:

```sh
npm install @vkma.dev/bridge
# или: pnpm add / yarn add / bun add
```

## Использование

```ts
import bridge from "@vkma.dev/bridge";

await bridge.send("VKWebAppInit");
const user = await bridge.send("VKWebAppGetUserInfo");

const off = bridge.subscribe(event => {
    if (event.detail.type === "VKWebAppUpdateConfig") {
        console.log(event.detail.data.appearance);
    }
});

// Вызовите, когда подписка больше не нужна.
off();
```

`send` возвращает промис с ответом хоста. TypeScript проверяет имя метода и параметры, а также выводит тип ответа.

## Таймауты и отмена

Без таймаута `send` ждёт ответ неограниченно. Третий аргумент позволяет ограничить ожидание или отменить его через `AbortSignal`:

```ts
const controller = new AbortController();

const user = await bridge.send("VKWebAppGetUserInfo", undefined, {
    timeout: 5000,
    signal: controller.signal,
});
```

Подробнее об ошибках и отмене в разделе [«Таймауты и отмена»](/bridge/send-options/).

## Отладка

Подключённая [панель devtools](/devtools/) автоматически показывает запросы и ответы экземпляра по умолчанию. Для своего логирования используйте `onSend` и `onEvent`:

```ts
const offSend = bridge.onSend(event => console.log(event.name, event.payload));
const offEvent = bridge.onEvent(event => console.log(event.kind, event.payload));
```

Обе функции возвращают функцию отписки.

## Типы и свои события

Типы параметров и ответов доступны из `@vkma.dev/bridge`. Отдельно устанавливать [`@vkma.dev/bridge-schema`](/bridge-schema/) для работы с мостом не нужно.

Если у вас собственный хост со своими событиями, добавьте их типы по инструкции [«Расширение каталога»](/bridge-schema/extending/).

## Транспорты

Мост работает в iframe, Android WebView, iOS WebView и React Native. Настраивать транспорт не нужно. Перед вызовом метода, который доступен не во всех клиентах, проверьте его через [`supportsAsync`](/bridge/transports/).

## Дальше

- [Скиллы Bridge для Codex и OpenCode](/mcp/#vkma-bridge)
- [События, подписки и обработка ошибок](/bridge/events/)
- [Таймауты и отмена запросов](/bridge/send-options/)
- [Создание отдельных экземпляров](/bridge/instances/)
- [Журнал событий](/bridge/tap/)
- [Проверка методов и окружения](/bridge/transports/)
- [Первый запуск мини-приложения внутри ВКонтакте](/create-vk-mini-app/)

## Ссылки

- [npm: @vkma.dev/bridge](https://www.npmjs.com/package/@vkma.dev/bridge)

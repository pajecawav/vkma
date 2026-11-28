---
title: "Поддержка методов и окружение: supportsAsync, isWebView"
description: "Как проверить, поддерживает ли клиент метод (supportsAsync), и где работает приложение: isWebView, isIframe, isEmbedded."
sidebar:
    order: 5
    label: "Методы и окружение"
---

Мост работает в четырёх окружениях: web (iframe внутри хоста), Android WebView, iOS WebView и React Native. Транспорт выбирается автоматически при каждом вызове, в порядке Android, iOS, React Native, web.

В web мост общается с хостом через `parent.postMessage` с `targetOrigin` `"*"`, потому что мини-приложение не знает адрес хоста заранее (vk.ru, m.vk.ru, мобильные клиенты).

## supportsAsync

Проверка поддержки метода зависит от окружения:

- Android и iOS WebView: синхронная проверка по наличию метода у нативного объекта, есть `AndroidBridge[method]` или `messageHandlers[method]`, значит метод поддерживается.
- В web мост один раз спрашивает хост и запоминает ответ, пока живёт экземпляр. Если хост не ответил, поддержанным считается только `VKWebAppInit`.

```ts
if (await bridge.supportsAsync("VKWebAppShowStoryBox")) {
    await bridge.send("VKWebAppShowStoryBox", props);
}
```

## Окружение

Семейство синхронных проверок на экземпляре:

- `isWebView()` — iOS или Android WebView;
- `isIframe()` — `window.parent !== window`;
- `isEmbedded()` — WebView или iframe, т.е. приложение живёт в хосте;
- `isStandalone()` — наоборот: открыто вне хоста.

Проверки окружения не заменяют `supportsAsync`: метод может быть поддержан на платформе, но недоступен в конкретном клиенте.

---
title: "Поддержка методов и окружение: supportsAsync, isWebView"
description: "Как проверить, поддерживает ли клиент метод (supportsAsync), и где работает приложение: isWebView, isIframe, isEmbedded."
sidebar:
    order: 5
    label: "Методы и окружение"
---

Перед вызовом метода проверьте, поддерживает ли его текущий клиент. Проверки окружения помогут отличить мини-приложение внутри хоста от страницы, открытой в обычном браузере.

## supportsAsync

`supportsAsync` возвращает `Promise<boolean>`. Используйте результат, чтобы скрыть недоступное действие или предложить другой способ:

```ts
import bridge from "@vkma.dev/bridge";

if (await bridge.supportsAsync("VKWebAppGetUserInfo")) {
    const user = await bridge.send("VKWebAppGetUserInfo");
    console.log(user);
}
```

В web результат проверки сохраняется на время жизни экземпляра. Пока хост не сообщил список методов, поддержанным считается только `VKWebAppInit`.

## Окружение

Все проверки синхронные и возвращают `boolean`:

| Метод                   | Когда возвращает `true`                      |
| ----------------------- | -------------------------------------------- |
| `bridge.isWebView()`    | Приложение открыто в iOS или Android WebView |
| `bridge.isIframe()`     | Страница открыта в iframe                    |
| `bridge.isEmbedded()`   | Приложение открыто в WebView или iframe      |
| `bridge.isStandalone()` | Страница открыта вне WebView и iframe        |

Проверки окружения не заменяют `supportsAsync`: метод может быть поддержан на платформе, но недоступен в конкретном клиенте.

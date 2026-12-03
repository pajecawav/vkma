---
title: "Настройки VKBridgeConfigProvider"
description: "Настройки VKUI из хоста, переопределение темы и ограничения провайдера."
sidebar:
    order: 2
    label: "Провайдер"
---

`VKBridgeConfigProvider` настраивает VKUI по данным хоста. Разместите его вокруг корневого компонента приложения:

```tsx
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";

<VKBridgeConfigProvider>
    <App />
</VKBridgeConfigProvider>;
```

Полный пример точки входа есть в [обзоре](/vkui-bridge/).

## Значения по умолчанию

| Настройка                                  | Значение                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `ConfigProvider.colorScheme`               | Тема хоста                                                               |
| `ConfigProvider.platform`                  | `"vkcom"` при `vk_platform=desktop_web`, иначе платформу определяет VKUI |
| `ConfigProvider.isWebView`                 | Результат `bridge.isWebView()`                                           |
| `ConfigProvider.hasCustomPanelHeaderAfter` | `true`, чтобы оставить место для кнопок хоста в `PanelHeader`            |
| Адаптивность                               | Режим и размеры области просмотра из настроек хоста                      |
| `AppRoot.safeAreaInsets`                   | Отступы безопасной области из событий хоста                              |
| `AppRoot.mode`                             | `"full"`                                                                 |

## Переопределение настроек

Провайдер принимает пропсы `ConfigProvider`. Явно переданное значение заменяет значение из хоста. Например, чтобы зафиксировать тёмную тему для всего приложения:

```tsx
<VKBridgeConfigProvider colorScheme="dark">
    <App />
</VKBridgeConfigProvider>
```

Таким же способом можно задать `locale` или `platform` для отладки. Если `colorScheme` не задан, тема продолжает обновляться по данным хоста.

Пропсы `AppRoot` и `AdaptivityProvider` провайдер не принимает. Если нужно изменить `mode`, задать свои отступы или адаптивность, подключите провайдеры VKUI самостоятельно и используйте [хуки](/vkui-bridge/hooks/).

## В обычном браузере

Вне WebView или iframe провайдер не получает тему хоста. VKUI выбирает её по настройкам системы, если вы не передали `colorScheme`.

Запрос `VKWebAppGetConfig` может завершиться ошибкой и вывести её в консоль. Эта ошибка сама по себе не останавливает приложение. Для проверки настроек хоста откройте приложение внутри VK.

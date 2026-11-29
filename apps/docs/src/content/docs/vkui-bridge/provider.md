---
title: "VKBridgeConfigProvider: композиция и перекрытия"
description: "VKBridgeConfigProvider: значения по умолчанию из моста, перекрытие пропсами и порядок композиции."
sidebar:
    order: 2
    label: "Провайдер"
---

`VKBridgeConfigProvider` — собранная VKUI-оболочка мини-приложения: три провайдера VKUI со значениями по умолчанию, вычисленными из моста. Оборачивает приложение целиком, внутри `StrictMode` и снаружи корневого компонента.

## Композиция

```tsx
<VKBridgeConfigProvider>
    <App />
</VKBridgeConfigProvider>
```

Внутри провайдер рендерит:

```tsx
<ConfigProvider /* значения из моста + ваши перекрытия */>
    <AdaptivityProvider /* transformVKBridgeAdaptivity(useBridgeAdaptivity()) */>
        <AppRoot mode="full" safeAreaInsets={insets}>
            {children}
        </AppRoot>
    </AdaptivityProvider>
</ConfigProvider>
```

Порядок зафиксирован: `ConfigProvider` → `AdaptivityProvider` → `AppRoot`. `AppRoot` идёт с `mode="full"`. Приложение живёт не в виджете, а на всём экране хоста.

## Что вычисляется

| Проп ConfigProvider         | Источник                                                                        |
| --------------------------- | ------------------------------------------------------------------------------- |
| `colorScheme`               | `VKWebAppUpdateConfig` + `VKWebAppGetConfig` при старте (`useBridgeAppearance`) |
| `platform`                  | `"vkcom"`, если `vk_platform === "desktop_web"` в параметрах запуска            |
| `isWebView`                 | `bridge.isWebView()`                                                            |
| `hasCustomPanelHeaderAfter` | всегда `true` — угол PanelHeader резервируется под контролы хоста               |
| пропсы `AdaptivityProvider` | `transformVKBridgeAdaptivity(useBridgeAdaptivity())`                            |
| `AppRoot.safeAreaInsets`    | `VKWebAppUpdateInsets` и отступы из конфига через `useBridgeInsets`             |

Логика каждого источника описана в [хуках](/vkui-bridge/hooks/). Провайдер просто собирает их в одно дерево.

## Перекрытие

Пропсы провайдера — все пропсы `ConfigProvider` (частично) плюс `children`. Явно переданный пропс побеждает вычисленное значение: провайдер применяет перекрытия последними, после значений из моста.

```tsx
// зафиксировать тему независимо от хоста
<VKBridgeConfigProvider colorScheme="dark">
    <App />
</VKBridgeConfigProvider>
```

Типичное применение: фиксированная тема для экрана настроек, платформа для отладки, `locale`. Если ничего не передано, работают значения из моста.

## Границы

- `platform` вычисляется только для `desktop_web`; на остальных платформах остаётся `undefined`, и VKUI берёт платформу из собственных эвристик.
- `useBridgeAppearance` вне мини-приложения возвращает `undefined` (см. [хуки](/vkui-bridge/hooks/)). В обычном браузере тему определяет VKUI, если вы не передали `colorScheme` явно.
- Вне мини-приложения запрос конфига при старте завершается ошибкой: она попадает в консоль, но не затрагивает приложение.

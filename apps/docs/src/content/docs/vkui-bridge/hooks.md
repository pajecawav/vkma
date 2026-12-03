---
title: "Хуки vkui-bridge: тема, отступы, адаптивность"
description: "useBridgeAppearance, useBridgeInsets, useBridgeAdaptivity: сигнатуры и ограничения."
sidebar:
    order: 1
    label: "Хуки"
---

Используйте хуки, если настраиваете провайдеры VKUI самостоятельно или хотите прочитать настройки хоста в компоненте. Для стандартного подключения достаточно [`VKBridgeConfigProvider`](/vkui-bridge/).

Хуки импортируются из `@vkma.dev/vkui-bridge` и используют экземпляр моста по умолчанию. Вызывайте их внутри React-компонента или другого хука.

## useBridgeAppearance

```ts
function useBridgeAppearance(): ColorSchemeType | undefined;
```

Возвращает `"light"` или `"dark"`. До получения данных и вне WebView или iframe возвращает `undefined`.

Хук запрашивает `VKWebAppGetConfig` при подключении и обновляет тему по `VKWebAppUpdateConfig`. Передайте результат в `ConfigProvider.colorScheme`. При `undefined` тему определяет VKUI.

При обработке старых названий схем `space_gray` и `vkcom_dark` соответствуют `"dark"`, остальные значения соответствуют `"light"`.

## useBridgeInsets

```ts
function useBridgeInsets(): SafeAreaInsets | undefined;
```

Возвращает отступы для `AppRoot.safeAreaInsets`. До получения события с отступами возвращает `undefined`.

Хук читает `VKWebAppUpdateInsets` и поле `insets` события `VKWebAppUpdateConfig`. Значение `bottom` больше 150 заменяет на `0`, чтобы высота виртуальной клавиатуры не увеличивала отступ приложения.

## useBridgeAdaptivity

```ts
interface BridgeAdaptivity {
    type: "adaptive" | "force_mobile" | "force_mobile_compact" | null;
    viewportWidth: number;
    viewportHeight: number;
}

function useBridgeAdaptivity(): BridgeAdaptivity;
```

Возвращает режим адаптивности и размеры области просмотра, которые сообщил хост. Начальное значение:

```json
{ "type": null, "viewportWidth": 0, "viewportHeight": 0 }
```

Хук запрашивает `VKWebAppGetConfig` при подключении и получает изменения из `VKWebAppUpdateConfig`. Данные без `viewport_width` или `viewport_height` не меняют результат. Неизвестный режим становится `null`, нечисловой или бесконечный размер становится `0`.

Для передачи в `AdaptivityProvider` преобразуйте результат через `transformVKBridgeAdaptivity`:

```tsx
import { transformVKBridgeAdaptivity, useBridgeAdaptivity } from "@vkma.dev/vkui-bridge";
import { AdaptivityProvider } from "@vkontakte/vkui";
import type { ReactNode } from "react";

function HostAdaptivity({ children }: { children: ReactNode }) {
    const adaptivity = useBridgeAdaptivity();

    return (
        <AdaptivityProvider {...transformVKBridgeAdaptivity(adaptivity)}>
            {children}
        </AdaptivityProvider>
    );
}
```

## Функции вычисления

Для преобразования уже полученных событий без React используйте обычные функции:

| Функция                                   | Что возвращает                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------- |
| `resolveAppearance(data)`                 | Тему из `BridgeConfigData`, включая старые названия схем                        |
| `resolveAdaptivity(data)`                 | Объект `BridgeAdaptivity` из `BridgeConfigData`                                 |
| `resolveInsets(event)`                    | Отступы из события моста или `null`, если событие не содержит подходящих данных |
| `transformVKBridgeAdaptivity(adaptivity)` | Пропсы `AdaptivityProvider` из `BridgeAdaptivity`                               |

`BridgeConfigData` описывает поля `scheme`, `appearance`, `insets`, `adaptivity`, `viewport_width` и `viewport_height`. Все поля необязательны, поскольку набор данных зависит от платформы.

Эти функции не подписываются на события и не отправляют запросы к хосту.

---
title: "Хуки vkui-bridge: тема, отступы, адаптивность"
description: "useBridgeAppearance, useBridgeInsets, useBridgeAdaptivity: сигнатуры и ограничения."
sidebar:
    order: 1
    label: "Хуки"
---

Три хука читают из событий моста то, что решил хост: тему, отступы безопасной области (safe-area insets) и адаптивность. Каждый хук работает с экземпляром моста по умолчанию.

## useBridgeAppearance

```ts
function useBridgeAppearance(): ColorSchemeType | undefined;
```

Тема хоста: приходит событием `VKWebAppUpdateConfig`, при старте запрашивается `VKWebAppGetConfig`. Возвращает `ColorSchemeType` (`"light"` | `"dark"`) или `undefined`.

Вне мини-приложения хук возвращает `undefined`. Тему определяет сам VKUI. Старые названия схем `space_gray` и `vkcom_dark` возвращаются как `"dark"`, остальные — как `"light"`.

## useBridgeInsets

```ts
function useBridgeInsets(): SafeAreaInsets | undefined;
```

Отступы безопасной области для `AppRoot.safeAreaInsets`. Читает события `VKWebAppUpdateInsets` и поле `insets` конфига. Вне мини-приложения возвращает `undefined`. VKUI сам решает, что делать, когда их нет.

`bottom` больше 150 обнуляется: без ограничения виртуальная клавиатура попадала бы в отступы при каждом фокусе поля ввода.

## useBridgeAdaptivity

```ts
interface BridgeAdaptivity {
    type: "adaptive" | "force_mobile" | "force_mobile_compact" | null;
    viewportWidth: number;
    viewportHeight: number;
}

function useBridgeAdaptivity(): BridgeAdaptivity;
```

Режим адаптивности, выбранный хостом: приходит событием `VKWebAppUpdateConfig`, при старте запрашивается `VKWebAppGetConfig`, дальше удерживаются последние полученные значения.

Неизвестное значение `adaptivity` становится `null`, нечисловые `viewport_width` и `viewport_height` — `0`.

Для `AdaptivityProvider` преобразуй значение функцией:

```ts
import { transformVKBridgeAdaptivity } from "@vkma.dev/vkui-bridge";

const adaptivityProps = transformVKBridgeAdaptivity(useBridgeAdaptivity());
```

## Функции вычисления

Логика хуков экспортирована отдельно, для тестов и кода без React:

- `resolveAppearance(data)` — `BridgeConfigData` → тема, с преобразованием старых названий схем;
- `resolveAdaptivity(data)` — директива → `BridgeAdaptivity` (неизвестные значения в `null`);
- `resolveInsets(event)` — оба источника отступов с ограничением для клавиатуры;
- `transformVKBridgeAdaptivity(adaptivity)` — словарь моста → пропсы `AdaptivityProvider`.

Общий тип полезной нагрузки — `BridgeConfigData` (пересечение полей `VKWebAppUpdateConfig`, результата `VKWebAppGetConfig` и `VKWebAppUpdateInsets`): `scheme`, `appearance`, `insets`, `adaptivity`, `viewport_width`, `viewport_height`. Все поля опциональны, хосты разных платформ присылают разные наборы.

Собранный из этих хуков провайдер описан в [провайдере](/vkui-bridge/provider/).

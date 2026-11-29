---
title: "@vkma.dev/bridge-schema — каталог событий VK Bridge"
description: "Каталог всех событий VK Bridge как данные: JSON Schema и типы TypeScript."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/bridge-schema` — JSON Schema каталог всех событий VK Bridge: параметры запроса методов, данные ответов и событий, соответствие `Result`/`Failed`, с типами TypeScript поверх. Основа каталога — [VKCOM/vk-bridge](https://github.com/VKCOM/vk-bridge) (MIT).

```sh
npm install @vkma.dev/bridge-schema
# или: pnpm add / yarn add / bun add
```

## Типы

Корневой модуль экспортирует типы полезных нагрузок и три карты каталога:

- `RequestPropsMap`: параметры запроса каждого отправляемого метода
- `ReceiveDataMap`: данные каждого принимаемого события
- `ReceiveEventMap`: соответствие метода именам его событий `Result`/`Failed`

```ts
import type { RequestPropsMap, UserInfo } from "@vkma.dev/bridge-schema";

type InitProps = RequestPropsMap["VKWebAppInit"];
```

## Расширение каталога

Карты объявлены как интерфейсы в корне пакета специально ради **слияния объявлений**: добавьте свои события (или события прокси-бэкенда) без своей версии пакета.

```ts
declare module "@vkma.dev/bridge-schema" {
    interface RequestPropsMap {
        VKWebAppMyCustomMethod: { foo: string };
    }
    interface ReceiveDataMap {
        VKWebAppMyCustomMethodResult: { bar: number };
        VKWebAppMyCustomMethodFailed: { error_type: string };
    }
    interface ReceiveEventMap {
        VKWebAppMyCustomMethod: {
            result: "VKWebAppMyCustomMethodResult";
            failed: "VKWebAppMyCustomMethodFailed";
        };
    }
}
```

После этого `send("VKWebAppMyCustomMethod", { foo: "x" })` полностью типизирован через [`@vkma.dev/bridge`](/bridge/) (он выводит типы ответов по этим картам).

Два правила:

- **Цель расширения — `@vkma.dev/bridge-schema`.** Объединяется только модуль, объявляющий интерфейсы; реэкспорты не объединяются.
- **Только расширение.** Слияние интерфейсов в TypeScript не меняет существующие члены; правки встроенного каталога появляются в новых версиях схемы.

## Каталог как данные

`@vkma.dev/bridge-schema/schema` экспортирует JSON-документ целиком для программ, которым нужен каталог во время выполнения: панелей devtools, инспектора, валидаторов.

## Дальше

- [Расширение каталога](/bridge-schema/extending/) — расширение трёх карт, свои методы и события
- [Каталог как данные](/bridge-schema/data/) — точки входа /schema и /catalogue, валидация, заготовки параметров

## Ссылки

- [npm: @vkma.dev/bridge-schema](https://www.npmjs.com/package/@vkma.dev/bridge-schema)

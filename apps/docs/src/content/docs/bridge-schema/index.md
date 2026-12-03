---
title: "@vkma.dev/bridge-schema"
description: "Каталог всех событий VK Bridge как данные: JSON Schema и типы TypeScript."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/bridge-schema` содержит типы параметров, ответов и событий VK Bridge, а также каталог в формате JSON Schema. Используйте пакет для своих инструментов или для работы с типами без моста.

Если вы используете [`@vkma.dev/bridge`](/bridge/), эти типы уже доступны из него. Отдельная установка не нужна.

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

Для собственного хоста можно добавить типы методов через `declare module`. Это не добавляет метод в VK, хост должен реализовать его сам.

```ts
// src/bridge-catalogue.d.ts
import "@vkma.dev/bridge-schema";

declare module "@vkma.dev/bridge-schema" {
    interface RequestPropsMap {
        VKWebAppMyCustomMethod: { foo: string };
    }
    interface ReceiveDataMap {
        VKWebAppMyCustomMethod: { bar: number };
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

В `ReceiveDataMap` укажите имя метода, а не его `Result`-события. Положите файл в каталог, включённый в `tsconfig.json`. Полный пример и ограничения есть в разделе [«Расширение каталога»](/bridge-schema/extending/).

## Каталог как данные

`@vkma.dev/bridge-schema/schema` экспортирует JSON-документ целиком для программ, которым нужен каталог во время выполнения: панелей devtools, инспектора, валидаторов.

## Дальше

- [Добавление своих методов и событий](/bridge-schema/extending/)
- [JSON Schema и заготовки параметров](/bridge-schema/data/)

## Ссылки

- [npm: @vkma.dev/bridge-schema](https://www.npmjs.com/package/@vkma.dev/bridge-schema)

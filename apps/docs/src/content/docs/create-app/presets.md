---
title: "Пресеты create-app: base, vkui и router"
description: "base, vkui и router: что генерирует каждый и кому он подходит."
sidebar:
    order: 1
    label: "Пресеты"
---

Пресетов три. Каждый строится на одном базовом шаблоне: React + Vite + `@vkma.dev/bridge`, devtools-плагин и деплой; поверх базового шаблона пресет добавляет зависимости и заменяет часть исходников. Выбирайте по потребности в библиотеке интерфейса и навигации. [Структура](/create-app/structure/) готового приложения отличается именно здесь.

## base

React + Vite + `@vkma.dev/bridge`, без библиотеки интерфейса.

- `src/App.tsx` — пример работы с мостом: типизированный `send("VKWebAppGetUserInfo")` и подписка на события хоста через `bridge.subscribe` (возвращает функцию отписки, её можно вернуть из `useEffect`).
- `src/main.tsx` отправляет `VKWebAppInit` (убирает экран загрузки хоста) и монтирует `<App />` в `StrictMode`.
- Стилизация — единственный `src/App.css`, никакого UI-фреймворка.

Берите, когда приносите свой UI-стек (Tailwind, другая библиотека) или хотите минимальную заготовку без лишнего слоя.

## vkui

`base` + VKUI 8, `@vkontakte/icons` и `@vkma.dev/vkui-bridge`.

- `src/main.tsx` подключает `@vkontakte/vkui/dist/vkui.css` и оборачивает приложение в `<VKBridgeConfigProvider>` из `@vkma.dev/vkui-bridge`: тема хоста, отступы безопасной области и адаптивность приходят из событий моста.
- `src/App.tsx` — оболочка из руководства по навигации VKUI: `SplitLayout` с боковой панелью из `Cell` на компьютере и `Epic` + `Tabbar` на мобильных. Активная история хранится в `useState`.
- Три истории в `src/views/`: `ProfileView`, `FeedView`, `MoreView`.

Бери, когда нужен фирменный вид VKUI, а переключение историй без URL-роутинга устраивает: навигация живёт в локальном состоянии.

## router

Пресет по умолчанию: `base` + `@vkma.dev/router` на TanStack Router + VKUI.

- `src/app.tsx` — дерево приложения: `createApp` с тремя `View`, модальным окном `settings` и popout `logout`; роутер на `createVkHistory` (hash-режим), `routeMasks` не даёт модальному окну писать свой путь в URL.
- `src/shell.tsx` — та же оболочка `Epic` + `Tabbar`, но активная история читается из роутера (`useActiveStory`), а вкладки — обёртки `createVkLink` с `replace`, чтобы кнопка «назад» не переключала вкладки.
- `src/panels/<история>/` — объявления `defineView("feed")` и панели вида `feedView.panel("post/$id", {}, () => import("./post.ui"))`: ленивые модули и типизированные параметры пути.
- `src/overlays.tsx` — глобальное модальное окно и popout, открываются с любой панели.
- `src/main.tsx` связывает историю с хостом: `createBridgeSync` сообщает хосту локацию, `createSwipeBackManager` включает нативный жест «назад» (swipe-back).

Берите для всего остального: панели с историей «назад», глубокими ссылками, модальными окнами и popout как URL. Если сомневаетесь — это безопасный выбор по умолчанию.

## Сравнение

|                                     | base    | vkui                     | router                                     |
| ----------------------------------- | ------- | ------------------------ | ------------------------------------------ |
| Библиотека интерфейса               | —       | VKUI 8                   | VKUI 8                                     |
| Навигация                           | вручную | Epic/Tabbar, `useState`  | Epic/Tabbar, история из URL                |
| URL: панели, модальные окна, popout | —       | —                        | есть                                       |
| `<VKBridgeConfigProvider>`          | —       | в `main.tsx`             | в `main.tsx`                               |
| Доп. зависимости                    | —       | vkui, icons, vkui-bridge | router, tanstack, vkui, icons, vkui-bridge |

## Создание проекта с пресетом

Пресет задаётся флагом `--preset`, а в интерактивном режиме — выбором из списка (по умолчанию `router`):

```sh
npm create @vkma.dev/app my-app -- --preset base
npm create @vkma.dev/app my-app -- --preset vkui
npm create @vkma.dev/app my-app -- --preset router   # и без флага
```

Все формы вызова и остальные флаги описаны в [CLI](/create-app/cli/).

Дальше: [структура сгенерированного приложения](/create-app/structure/).

---
title: "Пресеты create-app: base, vkui, router и game"
description: "Выберите React-шаблон для VK Mini Apps или кликер на TypeScript с VK Storage для VK Games."
sidebar:
    order: 1
    label: "Пресеты"
---

Для мини-приложения выберите один из трёх пресетов на React, для HTML5-игры — [game](#game). Во всех вариантах есть TypeScript, Vite, мост, devtools, настройки деплоя и отключённый по умолчанию туннель.

![Минимальное приложение с кнопкой VKWebAppGetUserInfo и данными тестового пользователя.](/screenshots/base.webp "base")
![Профиль на VKUI с вкладками «Профиль», «Лента» и «Ещё».](/screenshots/vkui.webp "vkui")
![Модальное окно «Поделиться записью» поверх записи в ленте.](/screenshots/router.webp "router")
![Кликер с бриллиантом, счётчиком очков, таймером и рекордом.](/screenshots/game.webp "game")

## base

React + Vite + `@vkma.dev/bridge`, без библиотеки интерфейса.

Подходит, если вы используете свою библиотеку компонентов или пишете интерфейс самостоятельно. Начните с `src/App.tsx`, где показаны запрос данных пользователя и подписка на события моста. Стили находятся в `src/App.css`.

## vkui

`base` + VKUI 8, `@vkontakte/icons` и `@vkma.dev/vkui-bridge`.

Подходит для интерфейса на VKUI без URL-роутинга. На компьютере используется боковая навигация, на телефоне вкладки. Переключение хранится в состоянии React, ссылка не меняется.

Редактируйте навигацию в `src/App.tsx`, экраны в `src/views/`. Провайдер темы, отступов и адаптивности хоста уже подключён.

## router

Пресет по умолчанию: `base` + `@vkma.dev/router` на TanStack Router + VKUI.

Выбирайте для приложения с переходами между панелями, историей возвратов и ссылками на отдельные экраны. В шаблоне есть примеры модального окна и popout, а также синхронизация навигации с хостом VK.

Маршруты находятся в `src/panels/`, общая навигация в `src/shell.tsx`, модальные окна и popout в `src/overlays.tsx`. Использование API описано в разделе [router](/router/).

## game

Кликер для [VK Games](/publish-vk-html5-game/) на TypeScript без React и игрового движка. За десять секунд нужно как можно больше раз нажать на бриллиант. Первое нажатие запускает таймер и приносит очко. При сворачивании игра встаёт на паузу. После возвращения следующее нажатие продолжает раунд и тоже приносит очко.

Внутри VK игра запрашивает личный рекорд через [VKWebAppStorageGet](https://dev.vk.ru/ru/bridge/VKWebAppStorageGet) и отправляет новый рекорд через [VKWebAppStorageSet](https://dev.vk.ru/ru/bridge/VKWebAppStorageSet) по итогам раунда. По прямой ссылке используется `localStorage` браузера. Если хранилище недоступно, можно продолжать играть.

Длительность раунда и правила меняйте в `src/main.ts`, работу с хранилищем — в `src/storage.ts`. Бриллиант находится в `src/diamond.svg`, стили — в `src/style.css`.

## Сравнение

|                            | base    | vkui                    | router                      | game       |
| -------------------------- | ------- | ----------------------- | --------------------------- | ---------- |
| Интерфейс                  | React   | React + VKUI 8          | React + VKUI 8              | DOM        |
| Навигация                  | вручную | Epic/Tabbar, `useState` | Epic/Tabbar, история из URL | Один экран |
| Ссылки на отдельные панели | Нет     | Нет                     | Есть                        | Нет        |
| `<VKBridgeConfigProvider>` | Нет     | Подключён               | Подключён                   | Нет        |

## Создание проекта с пресетом

Пресет задаётся флагом `--preset`, а в интерактивном режиме — выбором из списка (по умолчанию `router`):

```sh
npm create @vkma.dev/app my-app -- --preset base
npm create @vkma.dev/app my-app -- --preset vkui
npm create @vkma.dev/app my-app -- --preset router   # и без флага
npm create @vkma.dev/app my-game -- --preset game
```

Все формы вызова и остальные флаги описаны в [CLI](/create-app/cli/).

Расположение файлов и команды запуска описаны в [структуре приложения](/create-app/structure/).

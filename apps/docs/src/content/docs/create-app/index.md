---
title: "Создание проекта для VK Mini Apps или VK Games"
description: "Генератор мини-приложений и HTML5-игр для VK: Vite, мост, devtools и деплой за одну команду."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/create-app` создаёт проект на TypeScript и Vite с подключёнными мостом и devtools. Нужен Node.js 22.18 или новее.

Если это ваше первое мини-приложение, начните с [гайда от регистрации до запуска внутри ВКонтакте](/create-vk-mini-app/).

```sh
npm create @vkma.dev/app my-app
# или: pnpm create @vkma.dev/app my-app · yarn create @vkma.dev/app my-app
# bun: bunx @vkma.dev/create-app my-app
```

Выберите пресет в терминале и подтвердите установку зависимостей. Затем запустите приложение:

```sh
cd my-app
npm run dev
```

Если выбрали другой менеджер пакетов, используйте его команду запуска, например `pnpm dev`.

## Пресеты

| Пресет                  | Стек                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| `base`                  | React + Vite + `@vkma.dev/bridge`, devtools-панель, деплой, без библиотеки интерфейса        |
| `vkui`                  | `base` + VKUI 8, навигация Epic/Tabbar на локальном состоянии                                |
| `router` (по умолчанию) | `base` + `@vkma.dev/router` + VKUI, `View`, панели, модальные окна и popout, управляемые URL |
| `game`                  | Кликер на TypeScript с таймером, паузой и личным рекордом в VK Storage, без React            |

Подробнее о выборе в разделе [«Пресеты»](/create-app/presets/). Для запуска из скрипта укажите `--preset`, см. [CLI](/create-app/cli/).

## После создания проекта

- Откройте `/__vkma/` на dev-сервере, чтобы смотреть запросы моста в [панели devtools](/devtools/panel/).
- Для проверки на телефоне включите [туннель](/create-app/structure/#viteconfigts). По умолчанию он выключен.
- Перед [публикацией](/deploy/) замените `appId: 0` в `vkma-deploy.config.ts` на ID своего приложения и соберите проект.

В пресетах `vkui` и `router` [провайдер VKUI](/vkui-bridge/) уже подключён и получает тему, отступы и адаптивность от хоста.

## Дальше

- [Выбор пресета](/create-app/presets/)
- [Флаги CLI и запуск в CI](/create-app/cli/)
- [Файлы и скрипты проекта](/create-app/structure/)
- [VK Dev MCP, VKUI MCP и скиллы для ИИ-агентов](/mcp/)

## Ссылки

- [npm: @vkma.dev/create-app](https://www.npmjs.com/package/@vkma.dev/create-app)

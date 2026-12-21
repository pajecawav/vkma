---
title: "Как создать и опубликовать HTML5-игру во ВКонтакте"
description: "Создайте игру для ВК на JavaScript или перенесите готовую браузерную игру в VK Games. Пример кликера, подключение VK Bridge, хостинг и модерация."
sidebar:
    label: "Публикация HTML5-игры"
---

Соберём кликер на JavaScript без игрового движка, подключим VK Bridge и запустим игру внутри ВКонтакте на компьютере и телефоне. Это **VK Games**. У отдельной площадки VK Play свой порядок публикации.

Если у вас уже есть браузерная игра, сохраните свой движок и сборку. Добавьте `VKWebAppInit` в точку входа до загрузки тяжёлых ресурсов, как в примере ниже, и переходите к [размещению игры](#2-зарегистрируйте-игру-и-настройте-размещение).

## 1. Создайте кликер на JavaScript и подключите VK Bridge

Кнопка со счётчиком проверяет, что HTML и JavaScript загрузились. Строка под кнопкой показывает отдельно, ответил ли [официальный VK Bridge](https://dev.vk.ru/ru/games/bridge) на `VKWebAppInit`. Так можно отличить ошибку загрузки игры от ошибки связи с VK.

```sh
mkdir vk-clicker
cd vk-clicker
npm init -y
npm install @vkontakte/vk-bridge
npm install -D vite
```

```html
<!-- index.html -->
<!doctype html>
<html lang="ru">
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>VK Clicker</title>
    <button id="score" type="button">Очки: 0</button>
    <p id="bridge-status" role="status">Открыто вне ВКонтакте</p>
    <script type="module" src="./main.js"></script>
</html>
```

```js
// main.js
import bridge from "@vkontakte/vk-bridge";

if (!bridge.isStandalone()) {
    const status = document.querySelector("#bridge-status");
    status.textContent = "Ждём ответ от VK Bridge…";
    void bridge
        .send("VKWebAppInit")
        .then(() => {
            status.textContent = "VK Bridge ответил на VKWebAppInit";
        })
        .catch(error => {
            status.textContent = "Ошибка VKWebAppInit";
            console.error("VKWebAppInit:", error);
        });
}

const button = document.querySelector("#score");
let score = 0;
button.addEventListener("click", () => {
    score += 1;
    button.textContent = `Очки: ${score}`;
});
```

```sh
npx vite build --base=./
npx vite preview
```

Откройте локальный адрес из терминала. Кнопка должна увеличивать счётчик, а строка под ней — показывать «Открыто вне ВКонтакте». После запуска игры внутри VK строка должна подтвердить ответ на `VKWebAppInit`. Для публикации нужны файлы из `dist/`. Относительные пути позволяют загрузить ресурсы и при размещении игры в подкаталоге.

## 2. Зарегистрируйте игру и настройте размещение

1. В [кабинете разработчика VK](https://dev.vk.ru/ru/admin/apps-list) выберите **Создать приложение → Игра**. Укажите название и жанр и сохраните ID игры.
2. Разместите содержимое `dist/` на публичном HTTPS-хостинге. Подойдёт [хостинг статики VK Games](https://dev.vk.ru/ru/games/development/hosting/overview) или свой сервер с HTTPS. Откройте URL напрямую и проверьте, что HTML и ресурсы загружаются.
3. В [разделе «Настройки → Размещение»](https://dev.vk.ru/ru/games/settings/general/placement) укажите URL для нужных платформ. Для закрытой проверки используйте **Режим разработки** и отдельный URL для разработки. Скопируйте ссылку на игру из кабинета и откройте её как администратор.

## 3. Проверьте запуск игры в браузере и на телефоне

- **Игра работает по прямому URL, но не открывается в браузерном VK.** Посмотрите консоль: для запуска в iframe сервер не должен запрещать встраивание через `X-Frame-Options` или `Content-Security-Policy: frame-ancestors`.
- **В браузере работает, на телефоне нет.** Проверьте URL для мобильного приложения в кабинете, доверенный HTTPS-сертификат и загрузку ресурсов по HTTPS. Откройте именно ссылку игры в мобильном ВКонтакте.
- **Не видно ответа на `VKWebAppInit`.** Убедитесь, что игра запущена внутри VK. Посмотреть реальные сообщения на десктопе можно через [расширение VKMA Devtools](/devtools/extension/).

## 4. Подготовьте игру к модерации VK Games

Кликер из примера проверяет запуск. Попробуйте набрать несколько очков и перезагрузить страницу: счёт сбросится, потому что `score` хранится только в памяти. Перед публикацией проверьте в своей игре:

- **Сохранение прогресса.** Пройдите уровень, закройте игру и продолжите на другом устройстве под тем же аккаунтом. Для синхронизации можно использовать [VKWebAppStorageSet](https://dev.vk.ru/ru/bridge/VKWebAppStorageSet) и [VKWebAppStorageGet](https://dev.vk.ru/ru/bridge/VKWebAppStorageGet) или свой сервер.
- **Звук при сворачивании.** Сверните игру во время воспроизведения музыки. Звук должен остановиться. Повторите проверку с отключённой музыкой: после возвращения она должна остаться выключенной. См. [события сворачивания и восстановления игры](https://dev.vk.ru/ru/games/how-to/handle-minimize-and-restore-events).
- **Управление на телефоне.** Проверьте, что кнопки клиента VK не перекрывают меню, паузу и другие элементы управления.

Размещение файлов и появление в каталоге — разные шаги. После проверки игры подготовьте описание, иконку и скриншоты и отправьте заявку по [правилам публикации в каталоге VK Games](https://dev.vk.ru/ru/games/catalog/moderation).

## Что дальше

- Сверьте требования к запуску на разных платформах с официальным гайдом [«VK Games — первые шаги»](https://dev.vk.ru/ru/games/getting-started).
- Если ошибка возникает только на телефоне, посмотрите запросы и ответы VK Bridge через [удалённый инспектор](/devtools/inspector/).
- Если планируете монетизацию, изучите [требования VK Games к рекламе в играх](https://dev.vk.ru/ru/games/monetization/ad/overview).
- [Проверьте игру с помощью VK Dev MCP и официальных скиллов VK](/mcp/#как-проверить-игру-для-vk-games).

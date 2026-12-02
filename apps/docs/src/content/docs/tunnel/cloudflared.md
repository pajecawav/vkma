---
title: "Cloudflare Tunnel"
description: "Второй провайдер пакета: одноразовый URL без аккаунта или стабильный домен через токен из панели управления Cloudflare."
sidebar:
    order: 2
    label: "Cloudflare Tunnel"
---

Для использования Cloudflare установите [cloudflared](https://developers.cloudflare.com/tunnel/downloads/) и добавьте его в `PATH`. Пакет `@vkma.dev/tunnel` не устанавливает его автоматически.

| Режим        | Когда использовать                    | Требования                                      |
| ------------ | ------------------------------------- | ----------------------------------------------- |
| Quick Tunnel | Разовая проверка по временному адресу | Без аккаунта                                    |
| С токеном    | Постоянный адрес в настройках VK      | Аккаунт Cloudflare, домен и настроенный туннель |

## Quick Tunnel: адрес без аккаунта

```sh
npx vkma-tunnel --provider cloudflared
# или в vite.config.ts: vkmaTunnel({ provider: "cloudflared" })
```

Откройте адрес вида `https://<имя>.trycloudflare.com` из терминала. Запуск может занять около минуты. Если выданный адрес пока не отвечает, немного подождите и повторите запрос.

URL меняется при каждом запуске и может измениться при переподключении. Данные профилей OpenTunnel сохраняются. В этом режиме пакета доступ открыт всем, у кого есть ссылка.

[Ограничения Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/): до 200 одновременных запросов, затем ответ `429`. SSE не поддерживается, доступность не гарантируется.

## Токен: стабильный домен

1. Создайте туннель в [панели Cloudflare](https://one.dash.cloudflare.com/).
2. Добавьте публичное имя, например `app.example.com`, и направьте его на адрес локального сервера, например `http://localhost:5173`.
3. Скопируйте токен подключения и передайте его через переменную окружения:

```sh
export TUNNEL_TOKEN="<токен из панели>"
npx vkma-tunnel --provider cloudflared --cloudflared-mode token --cloudflared-hostname app.example.com
```

```ts
// vite.config.ts
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";

export default {
    plugins: [
        vkmaTunnel({
            provider: "cloudflared",
            cloudflared: { mode: "token", hostname: "app.example.com" },
        }),
    ],
};
```

Для плагина запустите Vite с той же переменной `TUNNEL_TOKEN`. Не добавляйте токен в репозиторий, даже несмотря на поддержку поля `cloudflared.token`.

Если профиль занят OpenTunnel, укажите другое имя через `--profile` или опцию `profile`. Не сбрасывайте рабочий профиль для смены провайдера.

## Заголовок Host

Для Quick Tunnel дополнительных настроек Vite обычно не нужно. Пакет задаёт заголовок `Host`, который принимает локальный сервер.

Если отключили переписывание через `hostRewrite: false` или `--no-host-rewrite`, разрешите суффикс временных адресов:

```ts
// vite.config.ts
export default {
    server: { allowedHosts: [".trycloudflare.com"] },
};
```

В режиме с токеном настройте параметр `Host header` маршрута в Cloudflare на `localhost:5173` или добавьте свой публичный домен в `server.allowedHosts`. Укажите свой порт вместо 5173. Опция `hostRewrite` пакета не переписывает заголовок для этого режима.

## Если соединение обрывается

Пакет по умолчанию использует `http2`. Не переключайте его на `quic`, если сеть блокирует UDP. Явная настройка транспорта задаётся через `cloudflared: { protocol: "quic" }`.

## Дальше

- [OpenTunnel](/tunnel/opentunnel/)
- [Флаги CLI](/tunnel/cli/)
- [Быстрый старт](/tunnel/)

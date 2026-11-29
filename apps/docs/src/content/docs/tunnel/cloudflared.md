---
title: "Cloudflare Tunnel: быстрый URL и стабильный домен"
description: "Второй провайдер пакета: одноразовый URL без аккаунта или стабильный домен через токен из панели управления Cloudflare."
sidebar:
    order: 2
    label: "Cloudflare Tunnel"
---

`cloudflared` — второй провайдер пакета. Нужен [исполняемый файл `cloudflared`](https://developers.cloudflare.com/tunnel/downloads/) в `PATH`. Пакет его не скачивает.

У провайдера два режима. Quick Tunnel даёт одноразовый адрес без аккаунта. Named tunnel с токеном даёт стабильный домен.

## Quick Tunnel: адрес без аккаунта

```sh
vkma-tunnel --provider cloudflared
# или в vite.config.ts: vkmaTunnel({ provider: "cloudflared" })
```

- Адрес одноразовый, вида `https://<случайное-имя>.trycloudflare.com`, и меняется на каждом запуске. Он подходит, чтобы открыть приложение с телефона. Для настроек VK-приложения он не подходит.
- Адрес может не отвечать до минуты. Пакет не печатает его, пока тот не ответит. Если минута прошла, пакет печатает адрес без проверки.
- Пакет ничего не сохраняет. Профиль и идентичность `opentunnel` остаются нетронутыми.
- [Cloudflare ограничивает Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/): 200 одновременных запросов, лишние получают `429`; Server-Sent Events не работают; доступность не гарантируется.
- Доступ открыт любому, у кого есть ссылка.

## Токен: стабильный домен

Создайте named tunnel в [панели управления Cloudflare](https://one.dash.cloudflare.com/). Добавьте ему публичное имя хоста на своём домене и направьте на `http://localhost:<порт>`. Токен передавайте только через переменную окружения.

```sh
export TUNNEL_TOKEN=… # токен из панели управления, не клади его в аргументы команды и в файл
vkma-tunnel --provider cloudflared --cloudflared-mode token --cloudflared-hostname app.example.com
```

```ts
// vite.config.ts
vkmaTunnel({
    provider: "cloudflared",
    cloudflared: { mode: "token", hostname: "app.example.com" },
});
```

Пакет читает и ключ `cloudflared.token` в конфиге. Но `vite.config.ts` обычно попадает в репозиторий, поэтому держите токен в `TUNNEL_TOKEN`.

Что учесть в режиме с токеном:

- Заголовок `Host` задаёт панель управления. Она решает, куда идёт трафик, поэтому пакет не может переписать `Host`. Откройте настройки туннеля и в разделе _Additional application settings_ выберите _HTTP_. Поставьте `Host header` в `localhost:<порт>`. Vite пропускает такой `Host` в `allowedHosts`. Или добавьте имя хоста в `server.allowedHosts`. Если пакет не может переписать `Host`, он печатает предупреждение.
- Профиль принадлежит одному провайдеру. Режимы, которые сохраняют запись (`opentunnel` и режим с токеном), откажутся работать под профилем другого провайдера. Возьми другой `--profile`. Quick Tunnel ничего не сохраняет и запускается под любым профилем.
- По умолчанию транспорт `http2`. Там, где закрыт UDP 7844, `quic` регистрируется, но падает каждые несколько секунд. Включить его можно только явно, ключом `cloudflared: { protocol: "quic" }`.

## Заголовок Host

В режиме Quick Tunnel `cloudflared` сам переписывает `Host` в `localhost:<порт>`. Проверка `allowedHosts` в Vite проходит без правок конфига, и HMR работает.

Если серверу нужен настоящий публичный `Host`, отключите переписывание ключом `hostRewrite: false` (в CLI `--no-host-rewrite`) и разрешите суффикс. Имя хоста каждый раз новое, поэтому отдельное имя в `allowedHosts` не поможет:

```ts
// vite.config.ts
export default {
    server: { allowedHosts: [".trycloudflare.com"] },
};
```

Без этого правила Vite отвечает `403 Blocked request`. С ним страница и HMR открываются.

## Дальше

- [OpenTunnel](/tunnel/opentunnel/) — провайдер по умолчанию со стабильным адресом.
- [CLI](/tunnel/cli/) — флаги `--cloudflared-*`.
- [Обзор](/tunnel/) — быстрый старт и общие правила.

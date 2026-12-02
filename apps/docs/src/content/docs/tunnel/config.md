---
title: "Конфигурация vkma-tunnel"
description: "Файл vkma-tunnel.config.ts: поиск, приоритет настроек и секции провайдеров."
sidebar:
    order: 4
    label: "Конфигурация"
---

CLI и плагин ищут `vkma-tunnel.config.{ts,mts,js,mjs,json}` в каталоге проекта, затем в родительских каталогах. Работает первый найденный файл. Флаги CLI и опции плагина имеют приоритет над файлом, затем идут значения по умолчанию.

## Пример

```ts
// vkma-tunnel.config.ts
import { defineTunnelConfig } from "@vkma.dev/tunnel";

export default defineTunnelConfig({
    provider: "opentunnel",
    port: 5173,
    profile: "my-app",
    opentunnel: {
        route: "@",
    },
});
```

TypeScript-конфиг работает без сборки: Node >= 22.18 выполняет TypeScript напрямую.

## Верхний уровень и секции провайдеров

Общие настройки задаются на верхнем уровне. Настройки провайдера задаются в секции `opentunnel` или `cloudflared`. Если выбран `opentunnel`, секцию `cloudflared` добавлять нельзя, и наоборот.

| Ключ       | Значение                                                    |
| ---------- | ----------------------------------------------------------- |
| `provider` | `opentunnel` (по умолчанию) или `cloudflared`               |
| `port`     | локальный порт, по умолчанию 5173                           |
| `host`     | локальный хост, по умолчанию `localhost`                    |
| `profile`  | имя сохранённого профиля, по умолчанию имя каталога проекта |

`port` и `host` из файла действуют для CLI. В Node API передавайте их в `createTunnel` явно. Плагин по умолчанию подключается к своему Vite-серверу и ищет конфиг от корня проекта Vite.

Для остальных настроек используйте файл, флаги или опции плагина. Через переменные окружения можно передать токен Cloudflare в `TUNNEL_TOKEN` и адрес своего сервера OpenTunnel в `OPENTUNNEL_API`.

Ключи секций описаны на страницах провайдеров: [OpenTunnel](/tunnel/opentunnel/), [Cloudflare Tunnel](/tunnel/cloudflared/).

## Опции плагина Vite

Передайте настройки в `vkmaTunnel()`:

```ts
// vite.config.ts
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";

export default {
    plugins: [vkmaTunnel({ profile: "my-app", qr: true })],
};
```

| Опция                       | По умолчанию                    | Для чего                                                             |
| --------------------------- | ------------------------------- | -------------------------------------------------------------------- |
| `enabled`                   | `true`                          | `false` отключает запуск туннеля                                     |
| `config`                    | Автоматический поиск            | Явный путь к файлу настроек                                          |
| `provider`                  | `"opentunnel"`                  | Выбор провайдера                                                     |
| `profile`                   | Имя каталога проекта            | Выбор сохранённого профиля                                           |
| `qr`                        | `false`                         | Показать QR-код адреса в терминале                                   |
| `open`                      | `false`                         | Открыть адрес в браузере компьютера                                  |
| `keepAlive`                 | `true`                          | Периодические запросы против простоя соединения                      |
| `hostRewrite`               | `true`                          | Переписывание заголовка `Host`, см. ниже                             |
| `port`, `host`              | Порт Vite и `localhost`         | Переопределить адрес локального сервера для перенаправления запросов |
| `opentunnel`, `cloudflared` | Настройки выбранного провайдера | Те же поля, что в секции провайдера в файле                          |

Опции плагина имеют приоритет над файлом. Поля `port` и `host` из файла не меняют адрес сервера, к которому подключён плагин.

## Заголовок Host

По умолчанию OpenTunnel и Cloudflare Quick Tunnel переписывают `Host`, поэтому менять `server.allowedHosts` в Vite не нужно.

Если вашему серверу нужен публичный `Host`, передайте `hostRewrite: false` в плагин или `--no-host-rewrite` в CLI. Тогда разрешите публичное имя в Vite:

```ts
// vite.config.ts
export default {
    server: {
        allowedHosts: ["your-id.opentunnel.xyz"],
    },
};
```

Замените имя на адрес своего туннеля, без `https://`. `vite preview` по умолчанию использует `server.allowedHosts`, но позволяет задать отдельный список в `preview.allowedHosts`. Не используйте `allowedHosts: true`, чтобы разрешить любые имена.

Если новый профиль OpenTunnel получил адрес уже после запуска Vite, перезапустите сервер после настройки. Плагин также добавляет сохранённое имя хоста в список разрешённых при следующем запуске.

Для Cloudflare Quick Tunnel разрешается суффикс `.trycloudflare.com`. В режиме Cloudflare с токеном заголовок настраивается в панели Cloudflare. Оба варианта описаны на странице [Cloudflare Tunnel](/tunnel/cloudflared/).

## Автодополнение в JSON

Для JSON-конфига добавьте `$schema`, и редактор подскажет ключи:

```jsonc
// vkma-tunnel.config.json
{
    "$schema": "https://unpkg.com/@vkma.dev/tunnel/schema/vkma-tunnel.config.schema.json",
    "provider": "opentunnel",
}
```

Схема входит в пакет как `@vkma.dev/tunnel/schema`.

## Дальше

- [Флаги CLI](/tunnel/cli/)
- [Опции Node API](/tunnel/node-api/)
- [Настройки OpenTunnel](/tunnel/opentunnel/)
- [Настройки Cloudflare Tunnel](/tunnel/cloudflared/)

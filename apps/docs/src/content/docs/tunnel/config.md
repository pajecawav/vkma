---
title: "Конфигурация vkma-tunnel"
description: "Файл vkma-tunnel.config.ts: поиск, приоритет настроек и секции провайдеров."
sidebar:
    order: 4
    label: "Конфигурация"
---

Пакет ищет файл `vkma-tunnel.config.{ts,mts,js,mjs,json}`, поднимаясь от текущей директории до корня. Работает первый найденный файл. Приоритет настроек такой: флаги CLI и опции плагина, затем файл, затем значения по умолчанию.

## Пример

```ts
// vkma-tunnel.config.ts
import { defineTunnelConfig } from "@vkma.dev/tunnel";

export default defineTunnelConfig({
    provider: "opentunnel", // по умолчанию; или "cloudflared"
    port: 5173, // по умолчанию
    host: "localhost", // по умолчанию
    // profile: "my-app", // по умолчанию имя директории проекта
    // Настройки провайдера живут в его секции, а не наверху:
    // opentunnel: {
    //     route: "@", // по умолчанию https://<id>.opentunnel.xyz, или метка поддомена
    //     api: "https://opentunnel.example", // свой сервер
    // },
});
```

TypeScript-конфиг работает без сборки: Node >= 22.18 выполняет TypeScript напрямую.

## Верхний уровень и секции провайдеров

Наверху находятся только ключи, которые понимает любой провайдер. Настройки провайдера живут в его секции, `opentunnel` или `cloudflared`. Секция при чужом провайдере даёт ошибку конфига. Пакет не принимает ключ, который провайдер молча проигнорирует.

| Ключ       | Значение                                                  |
| ---------- | --------------------------------------------------------- |
| `provider` | `opentunnel` (по умолчанию) или `cloudflared`             |
| `port`     | локальный порт, по умолчанию 5173                         |
| `host`     | локальный хост, по умолчанию `localhost`                  |
| `profile`  | профиль идентичности, по умолчанию имя директории проекта |

`port` и `host` из файла действуют для CLI и Node API. Плагин туннелирует живой Vite-сервер. Для него проект начинается с корня Vite: поиск конфига и профиль по умолчанию стартуют там.

Слоя переменных окружения нет. Два исключения: `TUNNEL_TOKEN` с токеном Cloudflare и `OPENTUNNEL_API` с адресом своего сервера opentunnel.

Ключи секций описаны на страницах провайдеров: [OpenTunnel](/tunnel/opentunnel/), [Cloudflare Tunnel](/tunnel/cloudflared/).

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

- [CLI](/tunnel/cli/) — флаги, которые перекрывают файл.
- [Node API](/tunnel/node-api/) — `createTunnel`.
- [OpenTunnel](/tunnel/opentunnel/) и [Cloudflare Tunnel](/tunnel/cloudflared/) — ключи секций провайдеров.

---
title: "@vkma.dev/tunnel — публичные HTTPS-туннели к локальному серверу"
description: "Публичный HTTPS-адрес для локального dev-сервера, чтобы открыть сборку на телефоне без деплоя."
sidebar:
    order: 0
    label: "Обзор"
---

`@vkma.dev/tunnel` даёт локальному dev-серверу публичный HTTPS-адрес. По нему сборку можно открыть на телефоне или отдать ссылку коллеге, ничего не деплоя. В пакете три входа: Vite-плагин, CLI `vkma-tunnel` и Node API. Провайдера два:

| Провайдер                                          | Адрес                                                            | Что нужно                                                                     |
| -------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [`opentunnel`](/tunnel/opentunnel/) (по умолчанию) | стабильный, `https://<id>.opentunnel.xyz`                        | ничего: аккаунт не нужен, ключ остаётся на вашей машине                       |
| [`cloudflared`](/tunnel/cloudflared/)              | одноразовый `*.trycloudflare.com` или стабильный на вашем домене | исполняемый файл `cloudflared`, для стабильного адреса ещё аккаунт Cloudflare |

## Быстрый старт

Vite-плагин не требует опций:

```ts
// vite.config.ts
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";

export default {
    plugins: [vkmaTunnel()],
};
```

```sh
npm install -D @vkma.dev/tunnel
# или: pnpm add -D / yarn add -D / bun add -D
npm run dev
```

Плагин читает фактический порт dev-сервера, поднимает туннель и печатает адрес рядом со строками Vite:

```text
  ➜  Local:   http://localhost:5173/
  ➜  tunnel  →  https://4bznf5jcbkct.opentunnel.xyz  (profile my-app · localhost:5173)
```

С `vite preview` плагин работает так же. Прод-сборку тоже можно открыть на телефоне без деплоя.

Запросы доходят до Vite без правок конфига. Пакет переписывает заголовок `Host` в адрес, который Vite всегда пропускает. HMR работает через туннель. Если туннель упал, dev-сервер продолжает работать, а в терминале появляется красная строка.

Опции (все необязательные): `enabled`, `config`, `provider`, `profile`, `qr`, `open`, `keepAlive`, `hostRewrite` и секция провайдера, `opentunnel` или `cloudflared`, с теми же ключами, что в конфиге. Плагин туннелирует тот сервер, к которому подключён.

## Что важно знать

- URL публичный. Любой, у кого есть ссылка, попадает на ваш dev-сервер. В `opentunnel` и в Quick Tunnel от Cloudflare авторизации нет. Если URL утёк, выполните `vkma-tunnel reset`.
- Остановка Vite закрывает туннель. Это происходит по Ctrl+C, по `q` и по SIGTERM. Сервис сразу отпускает маршрут. Без этого следующий запуск упирался бы в ошибку `route_conflict`.
- Vite отвечает "Blocked request" на чужой заголовок `Host`. По умолчанию пакет переписывает заголовок за вас. Отключите переписывание, только если серверу нужен настоящий публичный `Host`. Тогда передайте `hostRewrite: false` (в CLI `--no-host-rewrite`) и добавь адрес в `server.allowedHosts`. У нового профиля `opentunnel` адрес становится известен только после старта сервера. Тогда понадобится ещё один перезапуск, и плагин об этом напишет.

## Дальше

- [OpenTunnel](/tunnel/opentunnel/) — провайдер по умолчанию: стабильный адрес и профиль.
- [Cloudflare Tunnel](/tunnel/cloudflared/) — одноразовый адрес без аккаунта или стабильный домен.
- [CLI](/tunnel/cli/) — команды и флаги `vkma-tunnel`.
- [Конфигурация](/tunnel/config/) — файл `vkma-tunnel.config.*` и приоритет настроек.
- [Node API](/tunnel/node-api/) — `createTunnel` для скриптов и сборок.

## Ссылки

- [npm: @vkma.dev/tunnel](https://www.npmjs.com/package/@vkma.dev/tunnel)

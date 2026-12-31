---
title: "Devtools extension for Chrome and Firefox"
description: "VKMA Devtools for Chrome and Firefox: the same panel on a published build, in games and in third-party mini apps, where the dev-server plugin cannot reach."
sidebar:
    order: 5
    label: "Extension"
---

`VKMA Devtools` lets you debug published mini apps and games on VK websites. No dev server or app code changes are needed.

If you have not opened your game inside VK yet, start with the [HTML5 game testing and publishing guide](/en/publish-vk-html5-game/).

## What it does

Open a mini app on a supported website and click the floating button. Use the [panel](/en/devtools/panel/) to inspect requests and responses, call bridge methods and check launch parameters.

![The extension floats over the game. Its timeline shows initialization and VK Storage requests.](/screenshots/en/extension.webp)

Supported sites are vk.com, vk.ru and their subdomains, web.vk.me, dzen.ru, ok.ru, okcdn.ru, gameroom.games.mail.ru, vkvideo.ru and max.ru.

## Capture modes

No capture configuration is needed. The extension works with `@vkma.dev/bridge` and other bridges, including `@vkontakte/vk-bridge`. The `sniffer` label means it reads messages between the app and the host. It is not a connection error.

## Surfaces

| How to open it                 | Pages shown                                            |
| ------------------------------ | ------------------------------------------------------ |
| Floating button on the website | Mini apps in the current tab                           |
| Browser toolbar icon           | A combined timeline from all VK tabs in a separate tab |
| Chrome side panel              | Mini apps in the selected tab                          |

Open the side panel from the floating-button panel. On narrow screens, the action is in the ⋯ menu. Firefox has no side panel.

The extension defaults to Russian. Select **EN** in the header or **Switch to English** in the ⋯ menu on narrow panels. The extension saves the choice and updates all open extension panels immediately.

## Install from the repository

The extension is not in the extension stores yet. It is built from the repository. You need Node >= 22.18 and pnpm:

```sh
git clone --recursive https://github.com/pajecawav/vkma.git
cd vkma
pnpm install
pnpm build
pnpm --filter @vkma.dev/devtools-extension build:chrome
```

After building, load `apps/devtools-extension/dist` in the browser.

### Chrome

Chrome 142 or later is required.

1. Open `chrome://extensions`.
2. Enable "Developer mode".
3. Click "Load unpacked".
4. Select `apps/devtools-extension/dist`.

### Firefox

Build the version with the Firefox manifest and load it as a temporary add-on:

```sh
pnpm --filter @vkma.dev/devtools-extension build:firefox
```

1. Open `about:debugging` and choose "This Firefox".
2. Click "Load Temporary Add-on" and select `apps/devtools-extension/dist/manifest.json`.
3. Grant access to supported websites on the extension's page. Otherwise the panel will not appear.

Ready-made archives for both browsers are in `apps/devtools-extension/web-ext-artifacts/`.

## Limits

- The extension does not see a mini app opened as a top-level page without a VK host. It works only inside the listed hosts.
- The history does not survive a reload of the host page.

## Next

- [Using the panel](/en/devtools/panel/)
- [Inspector for phones and standalone pages](/en/devtools/inspector/)
- [Choosing a debugging method](/en/devtools/)

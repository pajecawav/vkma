---
title: "How to build and publish an HTML5 game on VK"
description: "Create a JavaScript game or bring an existing browser game to VK Games. Build a clicker, connect VK Bridge, set up hosting and prepare for review."
sidebar:
    label: "Publish an HTML5 game"
---

Build a JavaScript clicker without a game engine, connect VK Bridge and run the game inside VK on desktop and mobile. This guide covers **VK Games**. The separate VK Play platform has its own publishing process.

If you already have a browser game, keep your engine and build process. Call `VKWebAppInit` in the entry point before loading large assets, as in the example below, then skip to [hosting the game](#2-register-and-host-the-game).

## Quick start: use the game template

To start with a playable clicker, a timer and a saved personal best, use the [`game` preset](/en/create-app/presets/#game). You need Node.js 22.18 or later.

```sh
npm create @vkma.dev/app vk-clicker -- --preset game
cd vk-clicker
npm run dev
```

Tap the diamond for ten seconds. Switch tabs halfway through a round: when you return, the timer should wait for the next tap. The game saves your best in `localStorage` when opened directly and in VK Storage inside VK.

Stop the dev server, run `npm run build` and skip to [hosting the game](#2-register-and-host-the-game). To connect the bridge from scratch instead, start with the example below.

## 1. Build a JavaScript clicker and connect VK Bridge

The score button checks that the HTML and JavaScript loaded. The line below it shows separately whether the [official VK Bridge](https://dev.vk.ru/ru/games/bridge) replied to `VKWebAppInit`. That helps distinguish a broken game build from a failed VK connection.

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
<html lang="en">
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>VK Clicker</title>
    <button id="score" type="button">Score: 0</button>
    <p id="bridge-status" role="status">Opened outside VK</p>
    <script type="module" src="./main.js"></script>
</html>
```

```js
// main.js
import bridge from "@vkontakte/vk-bridge";

if (!bridge.isStandalone()) {
    const status = document.querySelector("#bridge-status");
    status.textContent = "Waiting for VK Bridge…";
    void bridge
        .send("VKWebAppInit")
        .then(() => {
            status.textContent = "VK Bridge replied to VKWebAppInit";
        })
        .catch(error => {
            status.textContent = "VKWebAppInit failed";
            console.error("VKWebAppInit:", error);
        });
}

const button = document.querySelector("#score");
let score = 0;
button.addEventListener("click", () => {
    score += 1;
    button.textContent = `Score: ${score}`;
});
```

```sh
npx vite build --base=./
npx vite preview
```

Open the local address from the terminal. Clicking the button should increase the score, while the line below should say “Opened outside VK.” When launched inside VK, the same line should confirm the reply to `VKWebAppInit`. Publish the contents of `dist/`. The relative asset paths also work when hosting the game in a subdirectory.

## 2. Register and host the game

1. In the [VK developer dashboard](https://dev.vk.ru/ru/admin/apps-list), choose **Create app → Game**. Enter the name and genre, and save the game ID.
2. Host the contents of `dist/` over public HTTPS. Use [VK Games static hosting](https://dev.vk.ru/ru/games/development/hosting/overview) or your own HTTPS server. Open the URL directly and check that the HTML and assets load.
3. In [Settings → Placement](https://dev.vk.ru/ru/games/settings/general/placement), set the URL for the platforms you want to support. To test privately, enable development mode and set a separate development URL. Copy the game link from the dashboard and open it as an administrator.

## 3. Test the game in a browser and on a phone

- **The direct URL works, but the game will not open in VK on the web.** Check the console for iframe restrictions. Your `X-Frame-Options` and `Content-Security-Policy: frame-ancestors` headers must allow the VK host to embed the game.
- **The game works in a browser but fails on a phone.** Check the mobile platform URL, confirm the certificate is trusted, and make sure all assets load over HTTPS. Open the game link inside the VK mobile client.
- **There is no response to `VKWebAppInit`.** Make sure you launched the game inside VK. The [VKMA Devtools extension](/en/devtools/extension/) can inspect the actual message exchange on desktop.

## 4. Prepare for VK Games moderation

The JavaScript example resets the score on reload. The `game` preset saves your best score from completed rounds. Before publishing your own game, check:

- **Saved progress.** Finish a level, close the game and continue on another device with the same account. Sync progress using [VKWebAppStorageSet](https://dev.vk.ru/en/bridge/VKWebAppStorageSet) and [VKWebAppStorageGet](https://dev.vk.ru/en/bridge/VKWebAppStorageGet) or your own server.
- **Sound when minimized.** Minimize the game while music is playing. The audio should stop. Repeat with music muted: it should stay muted when you return. See [game minimize and restore events](https://dev.vk.ru/en/games/how-to/handle-minimize-and-restore-events).
- **Mobile controls.** Make sure VK client buttons leave the menu, pause button and other game controls accessible.

Uploading the files and listing the game in the catalog are separate steps. Once the game works, prepare the description, icon, and screenshots, then follow the [VK Games catalog submission process](https://dev.vk.ru/ru/games/catalog/moderation).

## Next steps

- Check the launch requirements for each platform in the official [VK Games getting-started guide](https://dev.vk.ru/en/games/getting-started).
- If the issue only occurs on a phone, check VK Bridge requests and responses with the [remote inspector](/en/devtools/inspector/).
- If you plan to monetize the game, read [VK Games’ advertising requirements](https://dev.vk.ru/en/games/monetization/ad/overview).
- [Review your game with VK Dev MCP and official VK skills](/en/mcp/#review-a-game-for-vk-games).

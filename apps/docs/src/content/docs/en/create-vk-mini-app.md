---
title: "How to build a VK Mini App with React and Vite"
description: "Create a React project, register a VK Mini App, connect an HTTPS tunnel, and verify VK Bridge in the VK client."
sidebar:
    label: "Your first mini app"
---

Create a React and Vite project, register it in the VK developer dashboard, and open your local build inside VK. You can test it before deploying by exposing the local server through an HTTPS tunnel.

## 1. Create the project

Install Node.js 22.18 or later. Run:

```sh
npm create @vkma.dev/app my-app -- --preset base
cd my-app
npm run dev
```

Confirm dependency installation if prompted. The `base` preset already connects [VK Bridge](/en/bridge/) and sends `VKWebAppInit` from `src/main.tsx`. Use the `localhost` address from the terminal to work on the UI. Check the host response after opening the mini app inside VK.

If you want to start with VKUI or routing, compare the presets in the [vkma.dev quick start](/en/#quick-start).

## 2. Get the mini app ID

In the [VK developer dashboard](https://dev.vk.ru/ru/admin/apps-list), choose **Create app → Mini app**. Enter a name, choose a category, and confirm. Copy the ID from the app dashboard for deployment. See the [official VK guide](https://dev.vk.ru/ru/mini-apps/getting-started) for details and screenshots.

## 3. Open the local build inside VK

In `vite.config.ts`, change `enabled: false` to `enabled: true` on `vkmaTunnel()` and restart `npm run dev`. Wait for the HTTPS address in the terminal. The first run may take a few minutes to issue a certificate.

1. In the dashboard, open [**Settings → Placement**](https://dev.vk.ru/en/mini-apps/settings/general/placement). Enable development mode for the platform you want to test and set the tunnel address as the development URL. To test on a phone, configure the mobile app platform.
2. Open the mini app link from the dashboard as an administrator. On a phone, open it from Favorites in the VK mobile client.
3. Open `/__vkma/` on the same dev server. Find `VKWebAppInit` and the host response in the [devtools timeline](/en/devtools/panel/). If there is a request but no response, check that you opened the mini app link inside VK rather than visiting the tunnel URL directly.

If you cannot reach the tunnel, see [HTTPS tunnel troubleshooting](/en/tunnel/#if-the-tunnel-does-not-work).

## 4. Deploy the build

Set your app ID in `vkma-deploy.config.ts`, sign in, and build the project:

```sh
npx vkma-deploy login
npm run build
npm run deploy
```

Select which URLs to update, then verify them under **Placement**. If the development URL still points to your tunnel, change it or turn off development mode to test the hosted build. See [deploying to VK static hosting](/en/deploy/).

## Next steps

- Add screens and navigation with the [router guide](/en/router/).
- [Set up MCP and skills](/en/mcp/) so your AI agent can check the code against VK docs and inspect bridge responses.
- Once the app is ready for users, check VK’s requirements and [submit it to the mini app catalog](https://dev.vk.ru/en/mini-apps/catalog/moderation).
- If you are building a game, see [testing and publishing an HTML5 game on VK](/en/publish-vk-html5-game/).

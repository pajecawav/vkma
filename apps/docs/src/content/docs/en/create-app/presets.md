---
title: "create-app presets: base, vkui, router and game"
description: "Choose a React starter for VK Mini Apps or a TypeScript clicker with VK Storage for VK Games."
sidebar:
    order: 1
    label: "Presets"
---

Choose one of three React presets for a mini app or [game](#game) for an HTML5 game. All presets include TypeScript, Vite, the bridge, devtools, deployment settings and a tunnel that is off by default.

![A minimal app with a VKWebAppGetUserInfo button and a sample user’s details.](/screenshots/base.webp "base")
![A VKUI profile with Profile, Feed and More tabs.](/screenshots/vkui.webp "vkui")
![A share dialog over a post in the feed.](/screenshots/router.webp "router")
![A diamond clicker with a score, timer and personal best.](/screenshots/game.webp "game")

## base

React + Vite + `@vkma.dev/bridge`, no UI kit.

Choose this if you use your own component library or write the interface yourself. Start in `src/App.tsx`, which demonstrates fetching user information and subscribing to bridge events. Styles are in `src/App.css`.

## vkui

`base` + VKUI 8, `@vkontakte/icons` and `@vkma.dev/vkui-bridge`.

Choose this for a VKUI interface without URL routing. It uses sidebar navigation on desktop and tabs on phones. Navigation stays in React state and does not change the URL.

Edit navigation in `src/App.tsx` and screens in `src/views/`. The provider for the host's theme, insets and adaptivity is already connected.

## router

The default preset: `base` + `@vkma.dev/router` on TanStack Router + VKUI.

Choose this for panel navigation, back history and links to individual screens. The template includes modal and popout examples and synchronizes navigation with the VK host.

Routes are in `src/panels/`, shared navigation in `src/shell.tsx`, and modals and popouts in `src/overlays.tsx`. See [router](/en/router/) for API usage.

## game

A TypeScript clicker for [VK Games](/en/publish-vk-html5-game/) without React or a game engine. Tap the diamond as many times as you can in ten seconds. The first tap starts the timer and scores a point. Backgrounding the game pauses the round. The next tap after returning resumes it and scores another point.

Inside VK, the game reads the personal best with [VKWebAppStorageGet](https://dev.vk.ru/en/bridge/VKWebAppStorageGet) and writes a new record with [VKWebAppStorageSet](https://dev.vk.ru/en/bridge/VKWebAppStorageSet) at the end of the round. Opening the game directly uses the browser's `localStorage`. You can still play if storage is unavailable.

Change the round duration and rules in `src/main.ts` and persistence in `src/storage.ts`. The diamond lives in `src/diamond.svg` and the styles in `src/style.css`.

## Comparison

|                            | base         | vkui                    | router                   | game         |
| -------------------------- | ------------ | ----------------------- | ------------------------ | ------------ |
| Interface                  | React        | React + VKUI 8          | React + VKUI 8           | DOM          |
| Navigation                 | manual       | Epic/Tabbar, `useState` | Epic/Tabbar, URL history | One screen   |
| Links to individual panels | No           | No                      | Yes                      | No           |
| `<VKBridgeConfigProvider>` | Not included | Connected               | Connected                | Not included |

## Scaffolding a preset

The preset comes from the `--preset` flag, or from the interactive list (defaulting to `router`):

```sh
npm create @vkma.dev/app my-app -- --preset base
npm create @vkma.dev/app my-app -- --preset vkui
npm create @vkma.dev/app my-app -- --preset router   # also the no-flag default
npm create @vkma.dev/app my-game -- --preset game
```

All invocation forms and the remaining flags are covered in the [CLI](/en/create-app/cli/).

See [App structure](/en/create-app/structure/) for file locations and run commands.

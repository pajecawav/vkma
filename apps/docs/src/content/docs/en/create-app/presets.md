---
title: "create-app presets: base, vkui and router"
description: "base, vkui and router: what each one scaffolds and who it is for."
sidebar:
    order: 1
    label: "Presets"
---

Choose a preset by UI library and navigation requirements. All presets include React, TypeScript, Vite, the bridge, devtools, deployment settings and a tunnel that is off by default.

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

## Comparison

|                            | base         | vkui                    | router                   |
| -------------------------- | ------------ | ----------------------- | ------------------------ |
| UI kit                     | None         | VKUI 8                  | VKUI 8                   |
| Navigation                 | manual       | Epic/Tabbar, `useState` | Epic/Tabbar, URL history |
| Links to individual panels | No           | No                      | Yes                      |
| `<VKBridgeConfigProvider>` | Not included | Connected               | Connected                |

## Scaffolding a preset

The preset comes from the `--preset` flag, or from the interactive list (defaulting to `router`):

```sh
npm create @vkma.dev/app my-app -- --preset base
npm create @vkma.dev/app my-app -- --preset vkui
npm create @vkma.dev/app my-app -- --preset router   # also the no-flag default
```

All invocation forms and the remaining flags are covered in the [CLI](/en/create-app/cli/).

See [App structure](/en/create-app/structure/) for file locations and run commands.

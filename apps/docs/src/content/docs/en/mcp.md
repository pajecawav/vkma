---
title: "How to set up MCP and skills for VK Mini Apps and VK Games"
description: "Set up VK Dev MCP, VKUI MCP and devtools in Cursor, Claude Code or Codex. Check saved progress in an HTML5 game and inspect VK Bridge responses."
sidebar:
    label: "MCP and skills"
---

Why does a game lose progress after a restart? Why does a mini app show initials instead of a profile photo? With MCP (Model Context Protocol), your AI agent can compare your code with VK documentation and inspect actual VK Bridge responses.

| Server                                             | What the agent can check                                         | Source                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [VK Dev MCP](https://dev.vk.ru/en/development/mcp) | VK API and VK Bridge methods, parameters and limits on dev.vk.ru | [VK Dev Agent Kit](https://github.com/VKCOM/vk-dev-agent-kit)                         |
| [VKUI MCP](https://vkui.io/overview/agents/#mcp)   | Component props, hooks and examples for your version of VKUI     | [@vkontakte/vkui-mcp](https://github.com/VKCOM/VKUI/tree/master/packages/vkui-mcp)    |
| [Devtools MCP](/en/devtools/mcp/)                  | VK Bridge requests and responses in your running app             | [@vkma.dev/devtools](https://github.com/pajecawav/vkma/tree/master/packages/devtools) |

For an existing [HTML5 game](/en/publish-vk-html5-game/), keep your engine. Add `vk-dev-mcp` to your agent config and skip to the [game review](#review-a-game-for-vk-games). You don't need a `create-app` preset or VKUI.

## Start a new project with create-app

Use Node.js 22.18 or later to create a project with both documentation servers:

```sh
npm create @vkma.dev/app my-app -- --preset router --mcp
```

In an interactive terminal, you can omit `--mcp` and answer **Yes** to the MCP prompt. The generator writes `.mcp.json` at the root of `my-app`. The [preset](/en/create-app/presets/) determines which servers you get:

- `base` and `game` — `vk-dev-mcp` only;
- `vkui` and `router` — `vk-dev-mcp` and `vkui`.

Your MCP client starts the documentation servers. The generated `AGENTS.md` tells the agent how to adapt VK examples to the installed `@vkma.dev/*` packages. Access to the running app through devtools is a separate setting.

## Enable devtools MCP

The `create-app` template enables the panel but leaves agent access off (`mcp: false`). For local debugging without a tunnel, set `vkmaDevtools({ mcp: true })` in `vite.config.ts` and run `npm run dev`. In an existing project, [set up the Vite plugin](/en/devtools/vite/) first.

The `vkma` server runs alongside Vite. The examples below use port `5173`. If Vite picks another port, change both the URL and the `Origin` header. If you get a `403`, check that your client sends that header and connects locally.

Devtools lets the agent read the timeline and call methods on behalf of the app. Before starting a public tunnel, [configure token authentication](/en/devtools/mcp/#trust-modes) or turn off MCP in the plugin.

## Set up Cursor and Claude Code

Use `.mcp.json` at the project root for [Claude Code](https://code.claude.com/docs/en/mcp) and `.cursor/mcp.json` for [Cursor](https://cursor.com/docs/context/mcp). If the file exists, add only the missing entries to `mcpServers`. The generator preserves an existing `.mcp.json`.

This config includes all three servers. Omit `vkma` if you haven't enabled devtools MCP and `vkui` if you don't use VKUI. Set `VKUI_VERSION` to your installed version of `@vkontakte/vkui`, for example `8.4.0`.

```json
{
    "mcpServers": {
        "vk-dev-mcp": {
            "type": "stdio",
            "command": "npx",
            "args": ["-y", "@vkontakte/dev-mcp@latest", "serve"]
        },
        "vkui": {
            "type": "stdio",
            "command": "npx",
            "args": ["-y", "@vkontakte/vkui-mcp@1.1.0"],
            "env": { "VKUI_VERSION": "8.4.0" }
        },
        "vkma": {
            "type": "http",
            "url": "http://localhost:5173/__vkma/__mcp",
            "headers": { "Origin": "http://localhost:5173" }
        }
    }
}
```

## Set up Codex

For [Codex](https://developers.openai.com/codex/extend/mcp/), add the sections you need to `.codex/config.toml` in a trusted project or `~/.codex/config.toml` for all projects:

```toml
[mcp_servers.vk-dev-mcp]
command = "npx"
args = ["-y", "@vkontakte/dev-mcp@latest", "serve"]

[mcp_servers.vkui]
command = "npx"
args = ["-y", "@vkontakte/vkui-mcp@1.1.0"]
env = { VKUI_VERSION = "8.4.0" }

[mcp_servers.vkma]
url = "http://localhost:5173/__vkma/__mcp"
http_headers = { Origin = "http://localhost:5173" }
```

To keep the devtools settings without connecting, add `enabled = false` under `[mcp_servers.vkma]`. Change it to `true` when you enable the server in Vite.

## Sign in with VK ID

Open the project in your agent and ask:

> Use VK Dev MCP to look up VKWebAppGetUserInfo. Which response fields contain URLs for the user's photos? Link to the article.

The first time you request documentation, the agent calls `vk_auth_login`. Open the link in your browser, approve access with VK ID and ask the agent to continue. The server stores credentials in your OS keychain. You don't need a token in `.mcp.json`.

Look for `vk_docs_search` and `vk_docs_get_page` in the tool history. If the agent knows the URL, it can read the page directly. If sign-in stalls, ask it to check `vk_auth_status`. See [VK’s setup guide](https://dev.vk.ru/en/development/mcp) for account switching and sign-in errors.

## Example: why is the profile photo missing?

In the `router` preset, open the Profile tab («Профиль»). On your first connection to the [devtools panel](/en/devtools/panel/), confirm the browser with the one-time code from the terminal. [Launch the app inside VK](/en/create-vk-mini-app/) to get a real host response. A regular browser tab lets you check the UI when the host never responds.

Continue the conversation:

> List the devtools clients and wait for me to choose one. Find the last VKWebAppGetUserInfo request and its response without repeating the call. Compare field names against VK docs and omit personal data. Use VKUI MCP to check Avatar props and suggest how to show a photo with initials as a fallback.

Check the agent’s findings:

1. The agent searches `vkma:mcp-query-events` with `kind: "send"` and `name: "VKWebAppGetUserInfo"`, then passes the send’s `seq` as `requestSeq` to `vkma:mcp-get-request`. The status `unanswered-observed` means the log contains no response. It doesn't prove the request timed out.
2. The loader in `src/panels/profile/profile.panel.ts` waits up to 1500 ms and returns `user: null` on error. In this case the screen shows an ellipsis.
3. Even if the response contains a photo, `profile.ui.tsx` only renders initials in `Avatar`. Ask the agent to call `get_component_metadata` and `get_examples` with `name: "Avatar"` on `vkui` to find how to pass an image in the installed version.

## Install official VK Mini Apps skills

A skill gives the agent a workflow for a task. For example, `vk-mini-apps-sdk-integration` helps check app startup and `vk-mini-apps-moderation-precheck` helps prepare for moderation. Clients that support **Skills over MCP** can access the [full VK skill set](https://github.com/VKCOM/vk-dev-agent-kit/tree/master/packages/dev-skills) through VK Dev MCP.

If your agent sees the documentation tools but no skills, install the skills separately. The installer requires Node.js 22.20 or later. Run this in the project directory and select your agent and skills:

```sh
npx skills add https://github.com/VKCOM/vk-dev-agent-kit
```

VKUI offers [separate skills](https://vkui.io/overview/agents/#skills) for installation, documentation lookup and migration from v7 to v8:

```sh
npx skills add https://vkui.io
```

## Review a game for VK Games

[VK’s Game SDK integration instructions](https://github.com/VKCOM/vk-dev-agent-kit/blob/master/packages/dev-skills/vk-mini-apps-sdk-integration/references/games.md) cover game-specific checks, from saving progress to handling audio when minimized. Start with a player action:

> Use vk-mini-apps-sdk-integration. Find where the game saves a completed level and where it reads that progress on startup. Check the storage docs through VK Dev MCP. Can I continue on another phone with the same VK account?

If the game uses VK Bridge for storage, finish a level and look for `VKWebAppStorageSet` and its response in the [devtools timeline](/en/devtools/panel/). Open the game on another device and find `VKWebAppStorageGet`. Compare the keys used to write and read progress. If the game saves to your own server, inspect requests to that server instead.

For a [game with ads](https://dev.vk.ru/ru/games/monetization/ad/overview), ask `vk-mini-apps-monetization` to check that one ad view grants a reward only once, even if the event arrives twice.

Before submitting the game to the catalog:

> Use vk-mini-apps-moderation-precheck to review this HTML5 game before VK Games moderation. For each issue, cite the file and the VK requirement. List the checks I need to run on a phone separately.

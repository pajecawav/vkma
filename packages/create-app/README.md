# @vkma.dev/create-app

[![npm](https://img.shields.io/npm/v/@vkma.dev/create-app.svg)](https://www.npmjs.com/package/@vkma.dev/create-app)

Scaffold a VK Mini App or VK Game with TypeScript, Vite and the [@vkma.dev](https://github.com/pajecawav/vkma) stack (bridge, devtools, deploy).

Docs: https://vkma.dev/create-app

```sh
npm create @vkma.dev/app my-app
# or: pnpm create @vkma.dev/app my-app · yarn create @vkma.dev/app my-app
# bun: bunx @vkma.dev/create-app my-app
```

## Presets

| Preset             | Stack                                                                         |
| ------------------ | ----------------------------------------------------------------------------- |
| `base`             | React + Vite + `@vkma.dev/bridge`, devtools panel, deploy, no UI kit          |
| `vkui`             | `base` + VKUI 8, Epic/Tabbar navigation on local state                        |
| `router` (default) | `base` + `@vkma.dev/router` + VKUI, URL-driven views, panels, modals, popouts |
| `game`             | Vanilla TypeScript + Vite, ten-second diamond clicker with VK Storage         |

```sh
npm create @vkma.dev/app my-game -- --preset game
```

Tap the diamond to start. Backgrounding pauses the round; the next tap resumes it
and scores a point. Only new personal bests are saved to VK Storage, or to
`localStorage` outside VK. Edit the game in `src/main.ts` and persistence in `src/storage.ts`.

Every generated app ships with:

- `@vkma.dev/bridge`, the bridge with a built-in devtools tap
- the devtools vite plugin, mounting the `/__vkma/` panel (bridge timeline, clients, execute)
- `@vkma.dev/deploy`, shipped as `vkma-deploy.config.ts`, `npm run deploy`, `npx vkma-deploy login`
- `@vkma.dev/tunnel`, wired into `vite.config.ts` but **off by default** — opt in with `enabled: true` on `vkmaTunnel()` (the tunnel starts with the dev server) or run `npm run tunnel` in a second terminal
- TypeScript (strict), `engines`, README, `.gitignore`
- `AGENTS.md` with official VK Mini Apps and VK Games guides and the vkma.dev documentation index

The `vkui` and `router` presets also ship `@vkma.dev/vkui-bridge`, a preassembled `<VKBridgeConfigProvider>` (host theme, safe-area insets, adaptivity, `vkcom` platform) wired in `main.tsx`.
Their `AGENTS.md` also points to the installed version's VKUI docs.

## CLI

```
Usage: npm create @vkma.dev/app [path] [flags]

Flags:
  --preset <id>   Preset to scaffold (default: router)
  --pm <id>       Package manager: npm | pnpm | yarn | bun
                  (detected from the invoking command by default)
  --no-install    Skip installing dependencies
  --no-git        Skip git init
  --mcp           Add VK Dev MCP to .mcp.json, plus VKUI MCP for vkui and router
  --skills        Link bundled @vkma.dev skills for Codex and OpenCode after install
  -V, --version   Print the version
  -h, --help      Print this help
```

Interactive when attached to a TTY; fully flag-driven otherwise (CI-friendly).

## MCP and skills

Accept the MCP prompt (default: Yes) or pass `--mcp` in non-interactive runs.
The generator creates `.mcp.json` in the project root and preserves any existing file.
Every preset gets VK Dev MCP for VK API and Bridge documentation. The `vkui` and
`router` presets also get VKUI MCP; adjust `VKUI_VERSION` if your installed
version differs from the preset's. Devtools MCP is separate: the Vite plugin
starts with `mcp: false` and the generated README explains how to connect it.

Your MCP client starts the servers. Sign in with VK ID through your agent to read
VK documentation. See [VK Mini Apps MCP and skills](https://vkma.dev/en/mcp/)
for client setup, skill installation and a test prompt.

After installation, if any direct `@vkma.dev/*` dependencies ship skills, the
generator offers to link them for Codex and OpenCode (default: Yes). Pass
`--skills` to opt in without the prompt. This is independent of `--mcp`.

```sh
npm create @vkma.dev/app my-app -- --preset router --skills
```

Run `npm run skills:sync` after a deferred install (`--no-install`), after
cloning a project or to pick up new skills. The script uses `npx` and requires
Node.js 22.20+. It links skills from installed `@vkma.dev/*` packages, including
dev dependencies, into `.agents/skills/`. Every preset maps tasks in `AGENTS.md` to the
[Bridge](https://vkma.dev/en/mcp/#vkma-bridge), [devtools](https://vkma.dev/en/mcp/#vkma-devtools),
[tunnel](https://vkma.dev/en/mcp/#vkma-tunnel) and [deploy](https://vkma.dev/en/mcp/#vkma-deploy)
skills. The `vkui` and `router` presets add [VKUI host settings](https://vkma.dev/en/mcp/#vkma-vkui-bridge).
The `router` preset also includes [five navigation skills](https://vkma.dev/en/mcp/#vkma-router).

## Keeping templates fresh

Template dependencies are **exact pins** inside real `package.json` fragments
(`templates/*/package.json`), so Renovate bumps them natively, and every
scaffold hands out current versions. The CLI converts pins to caret ranges when writing
the user's `package.json`.

## Development

```sh
pnpm build        # tsdown → dist/cli.js
pnpm test         # unit tests (registry, fragments, scaffold assembly)
pnpm test:e2e     # scaffold + install + build every preset (needs dist)
```

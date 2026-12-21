# {{appTitle}}

Scaffolded with [`@vkma.dev/create-app`](https://github.com/pajecawav/vkma/tree/master/packages/create-app#readme) — preset: **{{presetTitle}}**. See the [preset guide](https://vkma.dev/en/create-app/presets/#{{presetId}}).

## Develop

```sh
npm install     # or pnpm install / yarn install / bun install
npm run dev     # or pnpm dev / yarn dev / bun run dev
```

The dev server also serves the [vkma.dev devtools](https://github.com/pajecawav/vkma/tree/master/packages/devtools#readme) panel at `/__vkma/` — a live timeline of every bridge event, connected clients and interactive `send`.

## MCP and VK Mini Apps skills

To link skills bundled with installed `@vkma.dev/*` packages for Codex and OpenCode, run `npm run skills:sync` after installing dependencies (Node.js 22.20+ with `npx`). If you accepted the skills prompt in `create-app`, the links are already in `.agents/skills/`. Run the script again after cloning the project or adding packages that ship skills.

If you enabled MCP, connect your agent to the servers in `.mcp.json`. Ask it to sign in with VK ID to read VK documentation. VK Dev MCP also provides official skills to clients that support Skills over MCP.

For other clients, install the official VK skills separately with Node.js 22.20 or later:

```sh
npx skills add https://github.com/VKCOM/vk-dev-agent-kit
```

See [MCP setup and example prompts](https://vkma.dev/en/mcp/).

### Local devtools MCP

Agent access to the live bridge is off by default. For local debugging without a tunnel, set `mcp: true` in `vite.config.ts`, start `npm run dev`, and merge this entry into your MCP client config. Match both ports to Vite's port.

```json
{
    "mcpServers": {
        "vkma": {
            "type": "http",
            "url": "http://localhost:5173/__vkma/__mcp",
            "headers": { "Origin": "http://localhost:5173" }
        }
    }
}
```

Before starting a public tunnel, turn devtools MCP off or [configure token authentication](https://vkma.dev/en/devtools/mcp/#trust-modes).

## Tunnel

[`@vkma.dev/tunnel`](https://github.com/pajecawav/vkma/tree/master/packages/tunnel#readme) gives the dev server a public HTTPS address with a stable per-project URL — open the app on a phone or wire the address into the VK app settings, without deploying. It is wired in but **off by default**; enable it one way:

- `enabled: true` on `vkmaTunnel()` in `vite.config.ts` — the tunnel starts together with the dev server and prints its URL next to Vite's own;
- or leave the plugin off and run `npm run tunnel` (or pnpm / yarn / bun) in a second terminal while the dev server runs.

Use one of the two, not both: they share the project's tunnel profile and would fight over its route. The URL is public — anyone who has it reaches your dev server.

## Build

```sh
npm run build   # type-checks (tsc) and bundles into dist/
```

## Deploy

1. Register your mini app or game at <https://dev.vk.ru/ru/admin/apps-list> and put its id into `vkma-deploy.config.ts` (`appId`).
2. Authorize once: `npx vkma-deploy login`.
3. Deploy: `npm run deploy`.

See the [@vkma.dev/deploy README](https://github.com/pajecawav/vkma/tree/master/packages/deploy#readme) for the full CLI reference.

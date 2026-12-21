---
title: "create-app CLI: flags and CI mode"
description: "create-app flags: preset, package manager, --mcp, --skills, --no-install and --no-git; interactive and CI modes."
sidebar:
    order: 2
    label: "CLI"
---

Pass a project directory and the flags you need. In a regular terminal, the generator asks for missing settings. For scripts and CI, pass them explicitly.

## Running it

The package is `@vkma.dev/create-app`, but every manager runs it its own way:

| Manager | Command                                              |
| ------- | ---------------------------------------------------- |
| npm     | `npm create @vkma.dev/app my-app -- --preset router` |
| pnpm    | `pnpm create @vkma.dev/app my-app --preset router`   |
| yarn    | `yarn create @vkma.dev/app my-app --preset router`   |
| bun     | `bunx @vkma.dev/create-app my-app --preset router`   |

npm requires `--` before flags. Do not add this separator for pnpm, yarn or bunx.

`my-app` sets the directory relative to the current one. Use `.` to create the project in the current directory.

## Flags

| Flag              | Meaning                                                                   |
| ----------------- | ------------------------------------------------------------------------- |
| `--preset <id>`   | Preset: `base`, `vkui`, `router` or `game` (default `router`)             |
| `--pm <id>`       | Package manager: `npm` \| `pnpm` \| `yarn` \| `bun`                       |
| `--no-install`    | Skip installing dependencies after the scaffold                           |
| `--no-git`        | Skip git repository init                                                  |
| `--mcp`           | Create `.mcp.json` with VK Dev MCP, plus VKUI MCP for `vkui` and `router` |
| `--skills`        | Link skills from installed `@vkma.dev/*` packages for Codex and OpenCode  |
| `-V`, `--version` | Print the version of `@vkma.dev/create-app`                               |
| `-h`, `--help`    | Print help                                                                |

The `--flag=value` form is supported, for example `--preset=base`. An unknown flag or missing required value causes an error.

By default, the generator uses the package manager you launched it with. Pass `--pm` to choose another.

The interactive MCP prompt defaults to **Yes**. In CI, only `--mcp` creates the config. The generator preserves an existing `.mcp.json`. See [MCP and skills for VK Mini Apps](/en/mcp/).

After installation, the generator offers to link skills (default: **Yes**) if the preset's `@vkma.dev/*` packages include any. In CI, pass `--skills`. This step requires Node.js 22.20 or later with `npx`. The `--skills` and `--mcp` flags work independently.

```sh
npm create @vkma.dev/app my-app -- --preset router --skills
```

With `--no-install`, the generator prints the command to link skills later. After `npm install`, run `npm run skills:sync` in the project directory. Use the same command to pick up new skills after updating packages.

## Interactive mode

Run the command without flags to choose a preset and confirm dependency installation and Git initialization. The default preset, `router`, includes VKUI and URL navigation.

If the directory is not empty, the generator asks for confirmation. Use an empty directory for a new project to avoid overwriting your files.

## Non-interactive mode (CI)

To run without prompts, specify the preset:

```sh
npm create @vkma.dev/app my-app -- \
  --preset base --no-install --no-git
```

`--no-install` and `--no-git` skip dependency installation and Git initialization. Omit them if you need those actions.

Without an interactive terminal, `--preset` is required. You can omit `--pm` if the generator detects the package manager from the invoking command. A non-empty directory causes this run to fail without writing files.

See [App structure](/en/create-app/structure/) for scripts to run, tunnel and publish the app.

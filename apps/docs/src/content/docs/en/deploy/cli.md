---
title: "The vkma-deploy CLI: commands, flags, exit codes"
description: "vkma-deploy commands: init, login, deploy, flags, prompts and exit codes."
sidebar:
    order: 1
    label: "CLI"
---

After installing the package, run `npx vkma-deploy`. Without a local installation, use `npx @vkma.dev/deploy`.

## Commands

| Command                           | What it does                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| `vkma-deploy [deploy] [flags]`    | Publish a finished build                                                             |
| `vkma-deploy wait <version>`      | Watch the queue for an existing hosting task                                         |
| `vkma-deploy init`                | Create a TypeScript or JSON config                                                   |
| `vkma-deploy login`               | Authorize via the browser, store the token locally                                   |
| `vkma-deploy logout`              | Remove stored credentials                                                            |
| `vkma-deploy config`              | Print the resolved config: each value's source plus warnings; the token stays hidden |
| `vkma-deploy completions <shell>` | Shell completion script: `bash`, `zsh`, `fish`                                       |

`init` does not overwrite an existing config. If the current directory contains `vk-hosting-config.json`, it imports settings without copying the token.

To create a config without prompts:

```sh
npx vkma-deploy init --app-id 42 --static-path ./dist --endpoints mobile,web
```

Without an interactive terminal, `--app-id` is required. `--static-path` defaults to `./dist`. `--endpoints` defaults to `mobile,mvk,web`, each using `index.html`.

If you run without a local installation, use JSON. The generated `vkma-deploy.config.json` includes an editor schema and needs no imports:

```sh
npx @vkma.dev/deploy init --format json --app-id 42
```

Use `vkma-deploy <command> --help` to see which flags a command accepts. `config` shows the selected file, absolute build paths, credential and proxy sources, and URL-switch policy without contacting VK. Pass deploy overrides to preview them, for example `vkma-deploy config --env production --no-update-prod`.

## Deploy flags

| Flag                                 | What it does                                                       |
| ------------------------------------ | ------------------------------------------------------------------ |
| `--env <dev\|production\|both>`      | Target environment (default `both`)                                |
| `--config <path>`                    | Explicit config file, skipping discovery (not supported by `init`) |
| `--timeout <sec>`                    | Hosting queue deadline (default 600; range 1–2,147,483 seconds)    |
| `--request-timeout <sec>`            | Deadline for each pre-queue VK API phase (default 60 seconds)      |
| `--upload-timeout <sec>`             | Bundle upload deadline including retries (default 600 seconds)     |
| `--test-group <name>`                | Deploy into a named test group (dev only)                          |
| `--proxy <url>`                      | Route all traffic through an HTTP(S) proxy                         |
| `--update-prod` / `--no-update-prod` | Whether to switch production URLs; see [URL policy](#url-policy)   |
| `--update-dev` / `--no-update-dev`   | Whether to switch dev URLs; same rules                             |
| `--dry-run`                          | Validate the config and build the archive without uploading        |
| `--interactive`                      | Prompt for missing values (TTY only)                               |
| `--yes`, `-y`                        | Skip the pre-deploy confirmation                                   |
| `--json`                             | Machine-readable NDJSON events on stdout                           |
| `--verbose`, `-v`                    | Debug output including HTTP requests (secrets masked)              |
| `--quiet`, `-q`                      | Errors only                                                        |
| `--no-color`                         | Disable colors (`NO_COLOR` is honored too)                         |
| `--status`                           | Enable OSC 7501 terminal status reports (off by default)           |
| `--help`, `-h` / `--version`, `-V`   | Help / version                                                     |

### Interactivity

In a terminal, the CLI shows a deployment plan. Press Enter to continue or `n` to cancel. `--yes` skips this confirmation.

Add `--interactive` to prompt for missing settings. Answers are not saved to the config. Required config fields must still be valid before the command runs.

VK may request a confirmation code. Enter it in the terminal or cancel with Ctrl+C. CI and `--json`/`--quiet` modes never prompt, so a code request causes an error.

### URL policy

Publishing a build and switching app URLs to it are separate settings. Use `--update-prod` or `--no-update-prod` for production and the corresponding `--update-dev` flags for dev.

| When a URL update setting is missing   | Behavior                                            |
| -------------------------------------- | --------------------------------------------------- |
| Regular terminal run                   | The CLI asks whether to switch the URL              |
| CI, no terminal, `--json` or `--quiet` | `E_UPDATE_FLAG_REQUIRED`, exit code `1`             |
| `--yes` or `--dry-run` in a terminal   | VK's default, shown as `server default` in the plan |

Explicit flags and `updateProd`/`updateDev` config fields take precedence over prompts. Declining a URL update does not cancel publication. In CI, set both policies explicitly, even with `--yes`.

### Terminal status

`--status` lets a compatible terminal show progress and pending confirmation through OSC 7501. It is off by default and does not add control sequences to JSON output.

## After a hosting queue timeout

If VK already created the task, the CLI prints the app ID, version, and a command to watch that same task:

```sh
vkma-deploy wait 17 --app-id 42 --env dev --timeout 120
```

Use the original connection settings. `wait` does not upload an archive, create a task, or submit a confirmation code. It only sees events VK still provides. If those events are unavailable, or task creation timed out before returning a version, check the VK dashboard before deploying again.

## login and logout

`login` authorizes you through the browser and stores the token at `$XDG_CONFIG_HOME/vkma/deploy/credentials.json` with mode `0600`. Set the app ID in the config or `VKMA_APP_ID` first. If the official `@vkontakte/vk-miniapps-deploy` token is already saved, you do not need to log in again.

`logout` removes the stored token; if the official tool's token is still installed, the CLI warns that the fallback remains usable.

## Exit codes

| Code  | Meaning                                 |
| ----- | --------------------------------------- |
| `0`   | success                                 |
| `1`   | config or user error                    |
| `2`   | network, timeout                        |
| `3`   | VK API error                            |
| `130` | aborted: Ctrl+C or a declined `Deploy?` |

## Next

- [Configuration](/en/deploy/config/)
- [Environment variables and CI](/en/deploy/env-and-ci/)

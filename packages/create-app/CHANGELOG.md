# @vkma.dev/create-app

## 0.6.0

### Minor Changes

- 6a71ed4: Offer bundled @vkma.dev skills for Codex and OpenCode through a prompt, `--skills` and `skills:sync`.

### Patch Changes

- d6513b0: Ship Bridge skills for initialization, storage and events and include them in every starter.
- 7a2c84a: Point starter agents to the bundled deployment, tunnel and VKUI Bridge skills.
- 6accb4e: Resize the content viewport when the on-screen keyboard opens in new apps and games.
- 9974517: Ship devtools skills for panel setup and MCP debugging in every starter.
- 7537807: Refresh starter and deployment dependencies and align devtools with Devframe 1.5.

## 0.5.0

### Minor Changes

- 446c1e6: Add a vanilla TypeScript `game` preset with a ten-second clicker and VK Storage records.
- f899024: Offer VK Dev MCP in every preset alongside VKUI MCP in `vkui` and `router`.

## 0.4.0

### Minor Changes

- f5a2a30: Generate `AGENTS.md` with project documentation links and offer VKUI MCP setup in VKUI presets.

## 0.3.0

### Minor Changes

- 814512f: Templates: ship `@vkma.dev/tunnel` — the vite plugin switched off by default, a `tunnel` script on port 5173, and a next-steps hint to enable it
- 1483e34: CLI: `-V, --version` prints the package version

## 0.2.1

### Patch Changes

- 937ab96: Router template: profile loader timeout + null fallback so the app renders in a plain browser tab
- 3460021: Templates: raise the @vkma.dev/deploy and @vkma.dev/devtools pins to 0.3.1 and 0.2.2

## 0.2.0

### Minor Changes

- 3641112: Router template: typed overlay definitions and a route-modal showcase

    - Global modals/popouts declared via `defineGlobalModal` / `definePopout` (the id is written once next to the component); tab links target the typed hub handles.
    - New `post/$id` route modal (`share.ui`) demonstrating typed `showModal(postPanel.modals.share, { params, props })` and `useModalProps(postPanel.modals.share)`.
    - Pins `@vkma.dev/router` `0.2.0` — publish the router before pushing, or the CI scaffold e2e installs a nonexistent version.

## 0.1.2

### Patch Changes

- 6bc6bb2: Run the overlay removal list before copying overlay files, fixing an empty src/app.tsx on case-insensitive filesystems (macOS, Windows)
- e0acfc3: Drop maintainer-only comments from the router template (hash-mode history internals, pending-render caveat)

## 0.1.1

### Patch Changes

- 73513c0: Fix: generated apps ship their `.gitignore` again. npm pack omits `gitignore` files from tarballs, so the template stores it dotless and the CLI writes it as `.gitignore` at scaffold time.

## 0.1.0

### Minor Changes

- a59f87c: Scaffold VK Mini Apps from templates: base, VKUI and router presets on Vite with the @vkma.dev stack

### Patch Changes

- 9d5c589: New package `@vkma.dev/vkui-bridge`: bridge-driven appearance, insets, adaptivity and a preassembled `VKBridgeConfigProvider`; the vkui/router templates ship it wired in `main.tsx` (and the router template pins 0.1.4).

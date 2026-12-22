# @vkma.dev/tunnel

## 0.1.2

### Patch Changes

- 7e345ab: Ship an agent skill for testing local builds inside VK over HTTPS.
- 7537807: Update OpenTunnel and finish tunnel cleanup when Vite 8.4 re-sends Ctrl+C.

## 0.1.1

### Patch Changes

- 47bc273: `--version` and the help banner report the installed package's version: it was frozen at build time, so a published release printed the previous one

## 0.1.0

### Minor Changes

- 574637e: Public HTTPS tunnels for local VK Mini App dev servers: `vkma-tunnel` CLI, `createTunnel()` Node API and a Vite plugin over two providers — opentunnel (stable per-project URLs) and Cloudflare Tunnel via `cloudflared` (quick and token modes).

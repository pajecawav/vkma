# Building the container images

From the repository root, with the workspace dependencies installed and Docker available:

```sh
bash deploy/static.sh build
bash deploy/peerjs/build.sh
```

The static image, `vkma-static:latest`, includes Caddy and freshly built files from `apps/docs/dist/` (port 8080), `apps/inspect/dist/` (8081) and `apps/sandbox/dist/` (8082). Route `sandbox.vkma.dev` to port 8082 and allow embedding by VK. The signaling server is built separately as `vkma-peerjs:latest`. Both commands accept an optional explicit image tag and print the resulting reference to stdout.

## Markdown responses on port 8080

For `GET` and `HEAD` on a docs page, list `text/markdown` first in `Accept`
at full weight (implicit or `q=1`). Caddy serves the corresponding `.md`
file internally, including `/index.md` for `/` and `/en.md` for `/en/`.
Other requests, including `*/*`, keep the normal HTML behaviour. Forward
`Accept` and respect `Vary: Accept` on both responses at any caching proxy.

To check a running image:

```sh
curl -i -H 'Accept: text/markdown' http://localhost:8080/bridge/tap/
node deploy/static/check-docs.mjs http://localhost:8080
```

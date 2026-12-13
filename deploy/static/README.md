# Building the container images

From the repository root, with the workspace dependencies installed and Docker available:

```sh
bash deploy/static.sh build
bash deploy/peerjs/build.sh
```

The static image, `vkma-static:latest`, includes Caddy and freshly built files from `apps/docs/dist/` and `apps/inspect/dist/`. The signaling server is built separately as `vkma-peerjs:latest`. Both commands accept an optional explicit image tag and print the resulting reference to stdout.

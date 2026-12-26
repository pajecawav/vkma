# The PeerJS signaling broker, built from the npm release of
# peers/peerjs-server (the `peer` package). Not the upstream
# peerjs/peerjs-server image: its 1.0.2 is a December 2023 snapshot on
# Node 18 (end of life) with ws 8.14.2, below the 8.17.1 that fixed
# CVE-2024-37890, a DoS on many HTTP headers that reaches a WebSocket
# broker. The same package here, on a current Node, taking today's
# patched transitive dependencies.
FROM node:26.15.1-alpine
ARG PEER_VERSION=1.0.2
RUN npm install --global --ignore-scripts "peer@${PEER_VERSION}" \
  && npm cache clean --force
# Nothing to write at runtime: the registry is memory, logs go to stdout.
USER node
EXPOSE 9000
ENTRYPOINT ["peerjs"]

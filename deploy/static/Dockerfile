FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0

ARG VKMA_REVISION
LABEL org.opencontainers.image.revision=$VKMA_REVISION

COPY Caddyfile /etc/caddy/Caddyfile
COPY --chmod=u=rwX,go=rX docs/ /srv/vkma/docs/
COPY --chmod=u=rwX,go=rX inspect/ /srv/vkma/inspect/
COPY --chmod=u=rwX,go=rX sandbox/ /srv/vkma/sandbox/

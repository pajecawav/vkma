FROM caddy:2.11.3-alpine@sha256:86deaf5e3d3408a6ccec08fbb79989783dd26e206ae10bcf78a801dc8c9ab794

ARG VKMA_REVISION
LABEL org.opencontainers.image.revision=$VKMA_REVISION

COPY Caddyfile /etc/caddy/Caddyfile
COPY --chmod=u=rwX,go=rX docs/ /srv/vkma/docs/
COPY --chmod=u=rwX,go=rX inspect/ /srv/vkma/inspect/

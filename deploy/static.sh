#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "$0")/.."

build_image() (
    set -euo pipefail
    revision=$(git rev-parse HEAD)
    image=${1:-vkma-static:latest}

    pnpm --filter '@vkma.dev/docs...' --filter '@vkma.dev/inspect...' --filter '@vkma.dev/sandbox...' build >&2
    for file in apps/docs/dist/index.html apps/inspect/dist/index.html apps/inspect/dist/inspector.js apps/sandbox/dist/index.html; do
        [[ -s $file ]] || { echo "Не найден результат сборки: $file" >&2; exit 1; }
    done

    context=$(mktemp -d)
    trap 'rm -rf -- "$context"' EXIT
    cp -- deploy/static/{Dockerfile,Caddyfile} "$context/"
    cp -a -- apps/docs/dist "$context/docs"
    cp -a -- apps/inspect/dist "$context/inspect"
    cp -a -- apps/sandbox/dist "$context/sandbox"
    rm -f -- "$context/docs/_headers" "$context/inspect/_headers"
    docker build --platform linux/amd64 --build-arg "VKMA_REVISION=$revision" --tag "$image" "$context" >&2
    printf '%s\n' "$image"
)

if [[ ${1:-} != build || $# -gt 2 ]]; then
    echo "Usage: bash deploy/static.sh build [IMAGE:TAG]" >&2
    exit 2
fi

build_image "${2:-}"

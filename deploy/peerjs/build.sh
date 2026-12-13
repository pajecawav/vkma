#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 1 ]]; then
    echo "Использование: bash deploy/peerjs/build.sh [IMAGE:TAG]" >&2
    exit 2
fi

cd -- "$(dirname -- "$0")"
image=${1:-vkma-peerjs:latest}
docker build --platform linux/amd64 --tag "$image" . >&2
printf '%s\n' "$image"

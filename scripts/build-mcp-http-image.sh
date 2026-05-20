#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ "${1:-}" == "--" ]]; then
  shift
fi

PLATFORM="${PLATFORM:-linux/amd64}"
PLATFORM_ARCH="${PLATFORM##*/}"
PACKAGE_VERSION="${IMAGE_VERSION:-${VERSION:-}}"
if [[ -z "$PACKAGE_VERSION" ]]; then
  PACKAGE_VERSION="$(node -e "process.stdout.write(require('./package.json').version || '')" 2>/dev/null || true)"
fi
PACKAGE_VERSION="${PACKAGE_VERSION:-0.1.0}"

MODE="${1:-export}"
IMAGE_NAME="${IMAGE_NAME:-zentao-mcp-http}"
IMAGE_TAG="${IMAGE_TAG:-${PACKAGE_VERSION}-${PLATFORM_ARCH}}"
DOCKERFILE="${DOCKERFILE:-deploy/mcp-http/Dockerfile}"
CONTEXT="${CONTEXT:-.}"
OUTPUT_DIR="${OUTPUT_DIR:-dist-docker}"

SAFE_IMAGE_NAME="${IMAGE_NAME//\//-}"
SAFE_IMAGE_NAME="${SAFE_IMAGE_NAME//:/-}"
OUTPUT_FILE="${OUTPUT_FILE:-$OUTPUT_DIR/${SAFE_IMAGE_NAME}-${IMAGE_TAG}.tar}"

usage() {
  cat <<'USAGE'
Build the HTTP MCP Docker image with docker buildx.

Usage:
  scripts/build-mcp-http-image.sh [export|load|push]

Modes:
  export  Build linux/amd64 by default and export a docker image tar.
  load    Build linux/amd64 by default and load it into local Docker.
  push    Build and push the image tag to a registry.

Environment variables:
  IMAGE_NAME    Image name. Default: zentao-mcp-http
  IMAGE_TAG     Image tag. Default: <package version>-<platform arch>, for example 0.1.0-amd64
  IMAGE_VERSION Version used by default IMAGE_TAG. Default: package.json version
  PLATFORM      Build platform. Default: linux/amd64
  OUTPUT_DIR    Export directory. Default: dist-docker
  OUTPUT_FILE   Export tar path. Default: dist-docker/<image>-<tag>.tar
  BUILDER       Optional docker buildx builder name.
  DOCKERFILE    Dockerfile path. Default: deploy/mcp-http/Dockerfile
  CONTEXT       Docker build context. Default: .

Examples:
  pnpm docker:pack:mcp-http:x86
  pnpm docker:load:mcp-http:x86
  pnpm docker:buildx:mcp-http
  pnpm docker:buildx:mcp-http -- load
  IMAGE_VERSION=1.0.0 pnpm docker:buildx:mcp-http
  IMAGE_NAME=registry.example.com/zentao/mcp-http IMAGE_TAG=1.0.0 pnpm docker:buildx:mcp-http -- push
USAGE
}

case "$MODE" in
  -h|--help|help)
    usage
    exit 0
    ;;
  export|tar|load|push)
    ;;
  *)
    echo "Unknown mode: $MODE" >&2
    usage >&2
    exit 2
    ;;
esac

if ! docker buildx version >/dev/null 2>&1; then
  echo "docker buildx is not available. Install Docker Buildx or enable the Docker CLI plugin." >&2
  exit 1
fi

build_args=(
  buildx
  build
  --platform "$PLATFORM"
  --file "$DOCKERFILE"
  --tag "$IMAGE_NAME:$IMAGE_TAG"
)

if [[ -n "${BUILDER:-}" ]]; then
  build_args+=(--builder "$BUILDER")
fi

case "$MODE" in
  export|tar)
    mkdir -p "$(dirname "$OUTPUT_FILE")"
    build_args+=(--output "type=docker,dest=$OUTPUT_FILE")
    ;;
  load)
    build_args+=(--load)
    ;;
  push)
    build_args+=(--push)
    ;;
esac

echo "Image:    $IMAGE_NAME:$IMAGE_TAG"
echo "Platform: $PLATFORM"
echo "Mode:     $MODE"
if [[ "$MODE" == "export" || "$MODE" == "tar" ]]; then
  echo "Output:   $OUTPUT_FILE"
fi

docker "${build_args[@]}" "$CONTEXT"

if [[ "$MODE" == "export" || "$MODE" == "tar" ]]; then
  echo "Exported docker image tar: $OUTPUT_FILE"
  echo "Load it with: docker load -i \"$OUTPUT_FILE\""
fi

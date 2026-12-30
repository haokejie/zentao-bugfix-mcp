#!/usr/bin/env bash
# 用原生 Linux runner 构建一次，原生包和 GHCR 镜像共享同一个程序。
set -euo pipefail
arch=${1:?Expected amd64 or arm64}
case "$arch" in
  amd64|arm64) ;;
  *) exit 2 ;;
esac
image="zentao-mcp-http:ci-$arch"
version=$(node -p "require('./package.json').version")
docker buildx build --platform "linux/$arch" --load --provenance=false \
  --label "org.opencontainers.image.source=https://github.com/haokejie/zentao-bugfix-mcp" \
  --label "org.opencontainers.image.revision=${GITHUB_SHA:?}" \
  --label "org.opencontainers.image.version=$version" \
  -f deploy/mcp-http/Dockerfile -t "$image" .
test "$(docker image inspect "$image" --format '{{.Architecture}}')" = "$arch"
export ZENTAO_MCP_HTTP_AUTH_TOKEN
ZENTAO_MCP_HTTP_AUTH_TOKEN=$(openssl rand -hex 24)
cid=$(docker run -d --platform "linux/$arch" --health-interval=2s -p 127.0.0.1::4333 \
  -e ZENTAO_MCP_HTTP_AUTH_TOKEN -e ZENTAO_ADMIN_PASSWORD="$(openssl rand -hex 24)" "$image")
trap 'docker rm -fv "$cid" >/dev/null' EXIT
for _ in {1..30}; do
  if [[ $(docker inspect -f '{{.State.Health.Status}}' "$cid") == healthy ]]; then break; fi
  sleep 1
done
test "$(docker inspect -f '{{.State.Health.Status}}' "$cid")" = healthy
url="http://$(docker port "$cid" 4333/tcp)"
curl -fsS "$url/healthz" | grep -F '"adminWebEnabled":true' >/dev/null
curl -fsS "$url/" | grep -F 'ZenTao MCP Admin' >/dev/null
ZENTAO_MCP_HTTP_URL="$url/mcp" node scripts/smoke.mjs http
mkdir -p target/release images
docker cp "$cid:/usr/local/bin/zentao-bugfix-mcp" target/release/zentao-bugfix-mcp
docker save "$image" | gzip -1 >"images/$arch.tar.gz"

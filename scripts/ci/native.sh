#!/usr/bin/env bash
set -euo pipefail
platform=${1:?Expected npm platform}
test "$(node -p "process.platform + '-' + process.arch")" = "$platform"
suffix=
if [[ "$platform" == win32-x64 ]]; then suffix=.exe; fi
file="zentao-bugfix-mcp$suffix"
binary="target/release/$file"
test "$("$binary" --version)" = "$(node -p "require('./package.json').version")"
node scripts/smoke.mjs stdio "$binary"

# 在各自的原生 runner 验证 npm 启动入口，再交给打包任务。
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
dest="$work/native/$platform"
mkdir -p "$dest" "$work/bin" release/native
cp apps/mcp-stdio/package.json "$work/"
cp apps/mcp-stdio/bin/zentao-bugfix-mcp.js "$work/bin/"
cp "$binary" "$dest/$file"
node scripts/smoke.mjs stdio node "$work/bin/zentao-bugfix-mcp.js"
cp "$binary" "release/native/$platform$suffix"

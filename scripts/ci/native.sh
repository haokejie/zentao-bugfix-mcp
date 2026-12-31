#!/usr/bin/env bash
set -euo pipefail
platform=${1:?Expected target platform}
test "$(node -p "process.platform + '-' + process.arch")" = "$platform"
suffix=
if [[ "$platform" == win32-x64 ]]; then suffix=.exe; fi
file="zentao-bugfix-mcp$suffix"
binary="target/release/$file"
test "$("$binary" --version)" = "$(node -p "require('./package.json').version")"
node scripts/smoke.mjs stdio "$binary"

mkdir -p release/native
cp "$binary" "release/native/$platform$suffix"

#!/usr/bin/env bash
set -euo pipefail
version=$(node -p "require('./package.json').version")
name=zentao-bugfix-mcp
assets=release/assets
mkdir -p "$assets" target/release
platforms=(darwin-arm64 darwin-x64 linux-x64 linux-arm64 win32-x64)
extra=()
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# 上传和下载 artifact 后执行权限会丢失。只在 Linux x64 上执行对应的文件。
for platform in "${platforms[@]}"; do
  binary="release/native/$platform"
  if [[ "$platform" == win32-x64 ]]; then binary+=.exe; fi
  test -s "$binary" || { echo "Missing $binary" >&2; exit 1; }
  case "$platform" in
    darwin-arm64) pattern='Mach-O.*arm64' ;;
    darwin-x64)   pattern='Mach-O.*x86_64' ;;
    linux-x64)    pattern='ELF 64-bit.*x86-64' ;;
    linux-arm64)  pattern='ELF 64-bit.*aarch64' ;;
    win32-x64)    pattern='PE32\+.*x86-64' ;;
  esac
  file -b "$binary" | grep -E "$pattern" >/dev/null || { echo "Wrong binary for $platform" >&2; exit 1; }
  dest="$assets/$name-$version-$platform"
  if [[ "$platform" == win32-x64 ]]; then
    cp "$binary" "$work/$name.exe"
    zip -qj "$dest.zip" "$work/$name.exe"
  else
    install -m 755 "$binary" "$work/$name"
    tar -czf "$dest.tar.gz" -C "$work" "$name"
  fi
  if [[ "$platform" == linux-x64 ]]; then
    install -m 755 "$binary" "target/release/$name"
  else
    extra+=("$platform=$binary")
  fi
done

node scripts/pack-stdio.mjs "${extra[@]}"
tarball="$assets/$name-$version.tgz"
mv "release/$name-$version.tgz" "$tarball"
npm install --prefix "$work/install" --offline --no-audit --no-fund --ignore-scripts "$PWD/$tarball"
for platform in "${platforms[@]}"; do
  suffix=
  if [[ "$platform" == win32-x64 ]]; then suffix=.exe; fi
  cmp "release/native/$platform$suffix" "$work/install/node_modules/$name/native/$platform/$name$suffix"
done
node scripts/smoke.mjs stdio "$work/install/node_modules/.bin/$name"
npm publish "$tarball" --access public --tag "${CHANNEL:?}" --ignore-scripts --dry-run
(cd "$assets" && sha256sum ./*.tar.gz ./*.zip ./*.tgz > SHA256SUMS && sha256sum -c SHA256SUMS)

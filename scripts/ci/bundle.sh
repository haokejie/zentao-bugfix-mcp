#!/usr/bin/env bash
set -euo pipefail
version=${VERSION:?Expected release version}
name=zentao-bugfix-mcp
assets=release/assets
mkdir "$assets"
platforms=(darwin-arm64 darwin-x64 linux-x64 linux-arm64 win32-x64)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# 下载 artifact 后恢复可执行权限，并核对解压出的文件与原始程序一致。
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
    unzip -p "$dest.zip" "$name.exe" | cmp "$binary" -
  else
    install -m 755 "$binary" "$work/$name"
    tar -czf "$dest.tar.gz" -C "$work" "$name"
    tar -xOzf "$dest.tar.gz" "$name" | cmp "$binary" -
  fi
done

(cd "$assets" && sha256sum ./*.tar.gz ./*.zip > SHA256SUMS && sha256sum -c SHA256SUMS)

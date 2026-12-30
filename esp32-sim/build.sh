#!/bin/bash
# Builds the simulator: PICSimLab's QEMU with our front program as its main file.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
ref=${1:?git ref or commit}
mkdir -p qemu
curl -fsSL "https://codeload.github.com/lcgamboa/qemu/tar.gz/$ref" | tar xz --strip-components=1 -C qemu
cp "$here/voltwren_host.c" qemu/system/main.c
cd qemu
# This program needs no network, so leave the network library out. The fork's build file ignores --disable-slirp.
sed -i "s/^if not get_option('slirp').auto() or have_system$/if get_option('slirp').enabled()/" meson.build
grep -q "^if get_option('slirp').enabled()$" meson.build
# On Windows, meson wants a real drive in the install folder, even though nothing is installed.
prefix=/usr/local
if command -v cygpath >/dev/null; then prefix=$(cygpath -m /c/qemu); fi
./configure --prefix="$prefix" --target-list=xtensa-softmmu --enable-gcrypt --disable-slirp --disable-werror \
  --disable-user --disable-docs --disable-vnc --disable-gtk --disable-sdl --disable-tools \
  --disable-guest-agent
exe=qemu-system-xtensa; if command -v cygpath >/dev/null; then exe=$exe.exe; fi
ninja -C build "$exe"

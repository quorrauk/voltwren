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
# LED strips: newer ESP32 programs switch the "send more" interrupt off for the last piece. The fork went on
# waiting for that interrupt, so the program stopped for good. Wait only for interrupts that are switched on.
rmt=hw/ssi/esp32_rmt.c
sed -i 's/if(s->int_raw & (1<<(channel+24)/if(s->int_raw \& s->int_en \& (1<<(channel+24)/' $rmt
sed -i 's/^        s->int_en=value;$/        s->int_en=value;\n        if((s->int_raw \& s->int_en)==0) qemu_irq_lower(s->irq);\n        if(s->unsent_data) esp32_rmt_timer_cb(s);/' $rmt
grep -q 'int_raw & s->int_en & (1<<' $rmt
grep -q 'if(s->unsent_data) esp32_rmt_timer_cb(s);' $rmt
# On Windows, meson wants a real drive in the install folder, even though nothing is installed.
prefix=/usr/local
if command -v cygpath >/dev/null; then prefix=$(cygpath -m /c/qemu); fi
./configure --prefix="$prefix" --target-list=xtensa-softmmu --enable-gcrypt --disable-slirp --disable-werror \
  --disable-user --disable-docs --disable-vnc --disable-gtk --disable-sdl --disable-tools \
  --disable-guest-agent
exe=qemu-system-xtensa; if command -v cygpath >/dev/null; then exe=$exe.exe; fi
ninja -C build "$exe"

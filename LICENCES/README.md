# Licences

Voltwren is built from open-source software. These files hold the licences.

- `screens.txt`: packages in the app's screens. The fonts are Atkinson Hyperlegible Next, Atkinson Hyperlegible Mono and OpenDyslexic, under the SIL Open Font License.
- `core.txt`: packages in the app's core.
- `kit/python`: Python, PlatformIO (Apache-2.0), esptool (GPL-2.0-or-later), mpremote (MIT) and what they need. Each keeps its licence beside its code, in `Lib/site-packages`. Voltwren starts them as separate programs.
- `kit/micropython-esp32.bin`: MicroPython (MIT), copyright Damien P. George and others.
- `kit/esp32-sim`: the ESP32 simulator, built from QEMU and PICSimLab's ESP32 support (GPL-2.0). It is a separate program. `COPYING.txt` is its licence, and `source` holds our own changes, the build script and the exact upstream commit.

The first time you build for a board, PlatformIO downloads its compiler and Arduino files. They come with their own licences. The Arduino core files are LGPL. If you sell a product with them inside, read what the LGPL asks for or ask a lawyer.

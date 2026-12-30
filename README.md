# Voltwren

A Windows app for making electronics: write the code, wire it safely, try it in a simulator, and put it on a real board. It works with the Arduino Uno and the ESP32, in Arduino C++ and MicroPython.

[Get the latest release](../../releases/latest)

## How it fits together

| Part | What it does | Where |
|---|---|---|
| Screens | TypeScript and Preact. They can't touch files, USB or the internet. | `src/` |
| Core | Rust. Checks every request, then does the work: files, history, backups, ports. | `src-tauri/src/` |
| Kit | Python, PlatformIO, esptool and mpremote. The core runs them as separate programs, through one file with a fixed list of jobs. | `kit/` |
| ESP32 simulator | QEMU with our own pin control. A separate GPL program. | `esp32-sim/` |

The Uno simulator runs the real compiled program (avr8js). The ESP32 simulator runs the real compiled program (QEMU). Python runs in MicroPython itself.

Lessons are in `src/content/`. The tests compile and run every one, and "Check my work" uses the same goals.

## Work on it

You need Node 24, Rust, and Windows for the full app. In PowerShell:

```
npm ci
./kit/prepare.ps1
npx tauri dev
```

Tests: `npm test`, then `npm run test:ui`, `python kit/test_kit.py`, and `cargo test` in `src-tauri`. GitHub runs them all, builds the installer, installs it on a clean Windows machine and uses it. To publish a release, raise the version in `tauri.conf.json`, add notes in `docs/releases`, then run the Voltwren workflow by hand on `main`.

[How it is kept secure](docs/security.md)

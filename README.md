# Voltwren

A Windows app for making electronics: write the code, wire it safely, try it in a simulator, and put it on a real board. It works with the Arduino Uno (R3 and R4 WiFi), the ESP32, the XIAO ESP32-S3 and the ESP32-C3 Super Mini, in Arduino C++. MicroPython works on the original ESP32.

[Get the latest release](../../releases/latest)

[Read the manual](docs/manual/README.md)

## How it fits together

| Part | What it does | Where |
|---|---|---|
| Screens | TypeScript and Preact. They can't touch files, USB or the internet. | `src/` |
| Core | Rust. Checks every request, then does the work: files, history, backups, ports. | `src-tauri/src/` |
| Kit | Python, PlatformIO, esptool and mpremote. The core runs them as separate programs, through one file with a fixed list of jobs. | `kit/` |
| ESP32 simulator | QEMU with our own pin control. A separate GPL program. | `esp32-sim/` |

The Uno simulator runs the real compiled program (avr8js). The ESP32 simulator runs the real compiled program (QEMU). Python runs in MicroPython itself. Newer boards have a stand-in: an Uno R4 program is built again for an older Uno, and a XIAO or ESP32-C3 program is built again for an original ESP32, with a pin map that the core writes.

**Step** adds a stop before each line of a copy of the program (`src/model/steps.ts`), and the simulator waits at each one. **Sums** for LEDs and pins are in `src/model/sums.ts`. The **multimeter** is in `src/model/meter.ts`, the **light show designer** in `src/model/show.ts`, and **two boards talking** in `src/content/talk.ts` and `src/partner.ts`: two simulators run at once, and the screens carry messages between them. **Wire it up** plans a breadboard in `src/model/breadboard.ts`. **Current** is in `src/model/flow.ts`, **rewind** in `src/model/tape.ts`, **"Why isn't it working?"** in `src/model/doctor.ts`, and the **live twin** in `src/content/twin.ts`. **Ready-made projects** are in `src/content/ready.ts`. **Starter code** for each part is in `src/content/starters.ts`.

**Circuits without a board** has its own engine in `src/sim/circuit.ts`. It solves the voltages and currents step by step, and the tests compare it with worked-out answers. The parts are in `src/model/circuit.ts`, and the ready-made circuits are in `src/content/circuits.ts`. **Explain this line** is a set of rules in `src/content/explain.ts`, and a test runs it over every line of code in the app. **Prop mode** is in `src/model/props.ts`.

**Build it yourself**, the tutorials where you type each line, is in `src/content/course.ts`. Lessons are in `src/content/`. The tests compile and run every one, and "Check my work" uses the same goals.

## Work on it

You need Node 24, Rust, and Windows for the full app. In PowerShell:

```
npm ci
./kit/prepare.ps1
npx tauri dev
```

Tests: `sh tests/libraries.sh` once, then `npm test`, then `npm run test:ui`, `python kit/test_kit.py`, and `cargo test` in `src-tauri`. GitHub runs them all, builds the installer, installs it on a clean Windows machine and uses it. To publish a release, raise the version in `tauri.conf.json`, add notes in `docs/releases`, then run the Voltwren workflow by hand on `main`. Installed copies update themselves only when the repository secret `TAURI_SIGNING_PRIVATE_KEY` is set and the releases are public.

[How it is kept secure](docs/security.md)

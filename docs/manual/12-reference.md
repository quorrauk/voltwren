# 12. Boards, parts, limits and files

## Boards

| | Uno R3 | Uno R4 WiFi | ESP32 | XIAO ESP32-S3 | ESP32-C3 Super Mini |
|---|---|---|---|---|---|
| Pins work at | 5 V | 5 V | 3.3 V | 3.3 V | 3.3 V |
| `analogRead` gives | 0 to 1023 | 0 to 1023 | 0 to 4095 | 0 to 4095 | 0 to 4095 |
| Current from one pin, comfortable | 20 mA | 8 mA | 20 mA | 20 mA | 20 mA |
| Resistor for a red LED | 220 Ω | 470 Ω | 220 Ω | 220 Ω | 220 Ω |
| I2C: SDA and SCL | A4 and A5 | A4 and A5 | 21 and 22 | D4 and D5 | 8 and 9 |
| The board's own light | Pin 13 | Pin 13 | Pin 2 on most boards | Its own pin, on when `LOW` | Pin 8, on when `LOW` |
| MicroPython in Voltwren | No | No | Yes | No | No |
| Wi-Fi uploads, two boards talking | No | No | Yes | Yes | Yes |
| Simulator | The real program | As an Uno R3 | The real program | As an ESP32 | As an ESP32 |

"Comfortable" is the figure that Voltwren's checks use.

### Uno R3 and R4 pins

| Pin | Digital out | Analogue in | Fade with analogWrite | Take care |
|---|---|---|---|---|
| 0 | Yes | | | Pins 0 and 1 carry uploads and serial messages. Anything wired here can stop uploads. |
| 1 | Yes | | | Pins 0 and 1 carry uploads and serial messages. Anything wired here can stop uploads. |
| 2 | Yes | | | |
| 3 | Yes | | Yes | |
| 4 | Yes | | | |
| 5 | Yes | | Yes | |
| 6 | Yes | | Yes | |
| 7 | Yes | | | |
| 8 | Yes | | | |
| 9 | Yes | | Yes | |
| 10 | Yes | | Yes | |
| 11 | Yes | | Yes | |
| 12 | Yes | | | |
| 13 | Yes | | | |
| A0 | Yes | Yes | | |
| A1 | Yes | Yes | | |
| A2 | Yes | Yes | | |
| A3 | Yes | Yes | | |
| A4 | Yes | Yes | | |
| A5 | Yes | Yes | | |

### ESP32 dev board pins

| Pin | Digital out | Analogue in | Take care |
|---|---|---|---|
| 0 | Yes | | Pin 0 is the BOOT button. If it is held low at power-on, your program won't start. |
| 1 | Yes | | Pin 1 carries serial messages to the computer. |
| 2 | Yes | Yes | Pin 2 is the blue light on most boards. Uploads can fail if something holds it high. |
| 3 | Yes | | Pin 3 carries serial messages from the computer. |
| 4 | Yes | Yes | |
| 5 | Yes | | |
| 12 | Yes | Yes | If pin 12 is held high at power-on, the board won't start. |
| 13 | Yes | Yes | |
| 14 | Yes | Yes | |
| 15 | Yes | Yes | |
| 16 | Yes | | |
| 17 | Yes | | |
| 18 | Yes | | |
| 19 | Yes | | |
| 21 | Yes | | |
| 22 | Yes | | |
| 23 | Yes | | |
| 25 | Yes | Yes | |
| 26 | Yes | Yes | |
| 27 | Yes | Yes | |
| 32 | Yes | Yes | |
| 33 | Yes | Yes | |
| 34 | No, listens only | Yes | |
| 35 | No, listens only | Yes | |
| 36 | No, listens only | Yes | |
| 39 | No, listens only | Yes | |

- Never use pins 6 to 11. They run the board's own memory, and using them crashes it.
- While Wi-Fi is on, only pins 32 to 39 can read analogue sensors.
- Pins 34, 35, 36 and 39 have no pull-up inside. A button there needs a 10 kΩ resistor to 3V3.

### XIAO ESP32-S3 pins

Write the name from the board, such as `D0`, in your code. A bare number means the chip's own number, which is different: `1` is the pad marked D0.

| Pin | Digital out | Analogue in | Number in the chip |
|---|---|---|---|
| D0 | Yes | Yes | 1 |
| D1 | Yes | Yes | 2 |
| D2 | Yes | Yes | 3 |
| D3 | Yes | Yes | 4 |
| D4 | Yes | Yes | 5 |
| D5 | Yes | Yes | 6 |
| D6 | Yes | | 43 |
| D7 | Yes | | 44 |
| D8 | Yes | Yes | 7 |
| D9 | Yes | Yes | 8 |
| D10 | Yes | Yes | 9 |

### ESP32-C3 Super Mini pins

| Pin | Digital out | Analogue in | Take care |
|---|---|---|---|
| 0 | Yes | Yes | |
| 1 | Yes | Yes | |
| 2 | Yes | Yes | Pin 2: The board looks at this pin while it starts. A part that holds it low can stop your program from starting. |
| 3 | Yes | Yes | |
| 4 | Yes | Yes | |
| 5 | Yes | | |
| 6 | Yes | | |
| 7 | Yes | | |
| 8 | Yes | | Pin 8 is also the board's blue light. The board looks at this pin while it starts. A part that holds it low can stop your program from starting. |
| 9 | Yes | | Pin 9: The board looks at this pin while it starts. A part that holds it low can stop your program from starting. |
| 10 | Yes | | |
| 20 | Yes | | |
| 21 | Yes | | |

## Parts

These are the parts in the **Add a part** list.

| Part | Legs you choose a pin for | Power | Extra part | What you can change on the bench | Typical current |
|---|---|---|---|---|---|
| LED light | long leg | From its pin | A resistor | | 10 mA |
| Push button | one side | None. It joins its pin to GND | | Hold to press | 0 mA |
| Dial (potentiometer) | middle leg | The board's own voltage | | Turned, 0 to 100% | 1 mA |
| Light sensor | join with resistor | The board's own voltage | 10 kΩ resistor | Brightness, 0 to 100% | 1 mA |
| Temperature sensor (TMP36) | middle leg | The board's own voltage | | Temperature, −10 to 60 °C | 1 mA |
| Distance sensor (HC-SR04) | Trig, Echo | 3.3 V or 5 V | | Distance, 2 to 400 cm | 15 mA |
| Buzzer (passive) | + leg | From its pin | | | 20 mA |
| Small servo (SG90) | orange wire | 5 V | | | 150 mA |
| Text display (16 × 2, I2C) | SDA, SCL | 3.3 V or 5 V | | | 25 mA |
| Colour LED strip (WS2812) | DIN (data in) | 5 V | | | 20 mA for each light |
| OLED screen (128 × 64, I2C) | SDA, SCL | 3.3 V or 5 V | | | 20 mA |
| Motion sensor (MPU-6050) | SDA, SCL | 3.3 V or 5 V | | Tilt forwards, −90 to 90°; Tilt right, −90 to 90°; Turning, −250 to 250° a second | 5 mA |
| Something else | signal | 3.3 V, 5 V or 12 V | | | 20 mA |

Currents are typical figures that Voltwren uses for battery life. An LED's real current depends on its resistor.

| Part | What the simulator expects |
|---|---|
| Text display | I2C address 0x27 |
| OLED screen | An SSD1306 or SSD1309 chip, at I2C address 0x3C |
| Motion sensor | I2C address 0x68 |
| Colour strip | 1 to 256 lights |
| Buzzer | A passive one, which plays the note you ask for |

## Limits

| What | Limit |
|---|---|
| Project name | 60 letters |
| Code files in a project | 60, each up to 1 MB |
| Libraries in a project | 30 |
| Program on an Uno R3 | 32,256 bytes |
| Earlier versions kept | 200 |
| Backups kept for each project | 10 |
| Notes | 20,000 letters |
| Photo in the log | 25 MB |
| Secret | Name up to 32 characters, value up to 500 |
| Graph | 6 readings at once, 20,000 points, lines up to 500 characters |
| Typing to a program | 250 letters at a time |
| Serial speeds | 300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400 |
| Rewind | The last minute |
| Light show | 60 lights and 60 steps. Each step lasts 10 to 60,000 ms |
| Circuit | 200 parts and wires, on a grid of 25 by 15 dots. A snap kit has 13 by 9 |
| Circuits kept | 500 |
| Message between two boards | 100 letters. Up to 10 wait to be read |
| Group name for talking boards | 20 letters |

## Where Voltwren keeps things

| What | Where |
|---|---|
| Your projects | `Documents\Voltwren`, or the folder you chose in **Settings** |
| Your circuits | `My circuits`, inside your projects folder |
| The app, with its licences folder | `%LOCALAPPDATA%\Voltwren` |
| Settings, your parts list and the backup lock | `%LOCALAPPDATA%\app.voltwren.ide` |
| Downloaded board tools | `%LOCALAPPDATA%\app.voltwren.ide\tools` |
| Passwords in Secrets | Windows Credential Manager |

To open a `%LOCALAPPDATA%` folder, paste the path into the address bar of File Explorer.

## What is in a project folder

| File or folder | What it holds |
|---|---|
| `voltwren.json` | The name, board, language and libraries |
| `wiring.json` | The parts and their pins |
| `src\` | Your code, and your notes in `notes.txt` |
| `platformio.ini` | Build settings. Voltwren writes this file again each time, so your changes to it don't last |
| `log\` | The invention log and its photos |
| `runs\` | Saved readings, as CSV files |
| `.history\` | Earlier versions |

You can copy a project folder to keep it, or open the files in another editor. Close the project in Voltwren first, so the two don't write over each other. Don't edit the files in `log`, because their fingerprints would no longer match.

### File types

| Ending | What it is |
|---|---|
| `.voltwren` | A shared project. It is a zip file |
| `.vwbackup` | A locked backup |
| `.net` | A netlist for KiCad |

## Files that Voltwren can add to your code

| File | Comes from | What you use |
|---|---|---|
| `TextDisplay.h`, `textdisplay.py` | A lesson, sample or part with a text display | [`TextDisplay`](04-code.md#use-a-text-display-without-a-library) |
| `wireless.h` | **Upload over Wi-Fi…** | `startWireless()`, `wirelessUpdates()` |
| `talk.h` | **Two boards talking…** | [`startTalking()`, `sendMessage()`, `nextMessage()`](08-wireless-and-lights.md#make-two-boards-talk) |
| `twin.h` | **Live twin** | `startTwin()`, `showTwin()` |
| `lightshow.h`, `lightshow.py` | **Design a light show…** | `startShow()` and `playShow()`, or `play_show()` |

Don't change these files. Voltwren may write them again. `wireless.h`, `talk.h`, `twin.h` and `lightshow.h` need a plain `setup()` and `loop()` in `main.ino`. `lightshow.py` needs a `while True:` loop.

## The tools inside

| Job | Tool |
|---|---|
| Builds C++ | PlatformIO, with the makers' own compilers |
| Simulates an Uno | avr8js, which runs the compiled program |
| Simulates an ESP32 | QEMU, which runs the compiled program |
| Runs Python in the simulator | MicroPython itself |
| Puts programs on an ESP32 | esptool, and mpremote for MicroPython files |

To read how Voltwren protects your computer and your passwords, see [How it is kept secure](../security.md). To work on the app itself, see the [main README](../../README.md#work-on-it).

Next: [13. Command reference](13-commands.md)

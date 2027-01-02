# Voltwren manual

Voltwren is a Windows app for making electronics. You write the code, check the wiring, try the project in a simulator, and put it on a real board. You can do all but the last step without owning any parts.

This manual covers version 0.7.0. You can read it in the app too: open **Manual**. It works without the internet. To see which version you have, open **Settings** and look under **About**.

![The Voltwren workspace. Code is on the left, with the serial monitor below it. The simulated board and its parts are on the right.](images/workspace.png)

## Where to start

| You want to | Read |
|---|---|
| Install Voltwren | [1. Install, update and remove](01-install.md) |
| Make something work today | [2. Quick start](02-quick-start.md) |
| Learn from the beginning | [Build it yourself](09-learn.md#build-it-yourself) |
| Try a circuit with no board and no code | [15. Circuits without a board](15-circuits.md) |
| Find a button | [3. The screens](03-screens.md) |
| Fix something that isn't working | [11. Fix problems](11-fix-problems.md) |
| Look up a pin, a limit or a file | [12. Boards, parts, limits and files](12-reference.md) |

## Contents

1. [Install, update and remove](01-install.md)
2. [Quick start](02-quick-start.md)
3. [The screens](03-screens.md): every page, tab, menu and keyboard shortcut
4. [Write code](04-code.md): the editor, files, libraries, secrets and earlier versions
5. [Plan and build the wiring](05-wiring.md): parts, checks, diagram, breadboard, sums, batteries and starting a circuit board
6. [Use the simulator](06-simulator.md): the bench, graphs, rewind, one line at a time, and the multimeter
7. [Use a real board](07-real-boards.md): drivers, uploads, the serial monitor and the live twin
8. [Wi-Fi uploads, talking boards and light shows](08-wireless-and-lights.md)
9. [Tutorials, lessons, puzzles and ready-made projects](09-learn.md)
10. [Keep and share your work](10-keep-and-share.md): notes, sharing, the invention log and backups
11. [Fix problems](11-fix-problems.md)
12. [Boards, parts, limits and files](12-reference.md)
13. [Command reference](13-commands.md)
14. [Words used in this manual](14-words.md)
15. [Circuits without a board](15-circuits.md): batteries, switches, transistors, a 555 timer and a snap kit on screen

## How to read this manual

- **Bold** words are buttons, tabs and menus, as they appear on the screen.
- `This kind of text` is code, a file name or something you type.
- "**More > Share…**" means: open the **More** menu, then choose **Share…**.

## What has been tested

Automatic tests run every lesson in the simulator, install the app on a clean Windows computer, and build a program for the boards. They can't plug in a board. When this manual was written, nobody had yet reported trying version 0.7.0 with real hardware. Chapters 7 and 8 describe what the app is built to do there. If your board does something else, [report it](https://github.com/quorrauk/voltwren/issues), and copy the exact message.

## Stay safe

- Unplug the board before you change any wires.
- Never connect a project to the mains, or open anything that plugs into the wall.
- Give every LED a resistor.
- Don't put 5 V into a pin on an ESP32 board. Those pins take 3.3 V.
- If something gets hot or smells, pull out the USB cable.
- Don't short, crush or puncture a lithium battery. Charge it only with the right charger.

Voltwren checks the parts you list. It can't see your real wires.

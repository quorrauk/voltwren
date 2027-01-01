# 4. Write code

## Choose a language

| | Arduino C++ | MicroPython |
|---|---|---|
| Works on | Every board Voltwren knows | The original ESP32 only |
| Start-up | Voltwren builds the program first | Starts at once in the simulator |
| Style | Stricter about `;` and `{ }` | Shorter, and uses spaces to group lines |
| Main file | `main.ino` | `main.py` |

If you can't decide, use C++. Most examples online are in C++, and it runs on every board here.

## The editor

- Voltwren saves as you type. The text under the project's name says **Saving…** or **Saved**.
- Rest the mouse on a word to see what it does.
- Press **Explain this line**, or **F1**, to read what a whole line does. See [Explain this line](#explain-this-line).
- Press **Ctrl+Space** for suggestions.
- To line up C++ code, press **Alt+Shift+F** or choose **More > Tidy the code**.

[Chapter 13](13-commands.md) lists the commands that Voltwren explains.

## Explain this line

Voltwren can say what any line of your program does, in plain English.

1. Click the line.
2. Press **Explain this line**, or **F1**. The **Help** tab opens.
3. Click other lines. The explanation follows the cursor.

![The Help tab explaining a line of code.](images/explain.png)

It uses the names of your own parts. For `digitalWrite(LIGHT, HIGH);` it might say "Turns on pin 13 (your Red LED)." It also notices some slips, such as one `=` where you need two.

Voltwren works this out by itself, without the internet. It says what the line tells the board to do, not whether that was a good idea. When it meets a command it doesn't know, it says so.

## Add more files

Long programs are easier to read in several files.

1. Press **Add file**.
2. Type a name such as `lights.h` or `lights.py`, then press **Add**.
3. Use it from the main file. In C++ write `#include "lights.h"`. In Python write `import lights`.

Names can use letters, numbers, `_` and `-`. They start with a letter or `_`, and end in `.ino`, `.cpp`, `.h`, `.py` or `.txt`.

To remove a file, open it and press **Remove this file**. You can get it back from the **History** tab. You can't remove the main file.

## Fix build errors

When a build fails, Voltwren underlines the line and explains the mistake below the code. Press the message to go to the line. Open **What the tool said** to read the compiler's own words, which help when you search online.

Start with the first message. One mistake often causes several messages. [Chapter 11](11-fix-problems.md#what-the-error-messages-mean) explains the common ones.

## Open an Arduino sketch

1. On the **Home** page, press **New project**.
2. Choose the board the sketch is for.
3. Press **Open an Arduino sketch instead**, and choose the `.ino` file.

Voltwren copies the sketch and its other code files into a new project. Your original stays where it was. Then:

- Add the libraries the sketch needs, in the **Libraries** tab.
- Add the parts to the **Wiring** tab, so that the simulator and the checks can use them.

## Libraries

A library is code that someone else wrote and shared. Many displays and sensors need one. The **Libraries** tab is for C++ projects.

![The Libraries tab. It shows one library in the project, and a search for "servo" with an Add button.](images/libraries.png)

### Add a library

1. Open the **Libraries** tab.
2. Type a word, such as `servo`, and press **Search**. This needs the internet.
3. Press **Add** beside the one you want. Check the name and author against the example you are following, because many libraries have similar names.
4. Add its `#include` line to your code. The library's own page gives it.
5. Press **Run**. Voltwren downloads the library with the build.

Voltwren keeps the exact version you added, so the project still builds the same way later. To change version, press **Remove**, then search again and add the newest one. Libraries come only from the PlatformIO registry, and a project can have up to 30.

### If a library wants to run a script

Some libraries run a script on your computer while they build. Voltwren stops and shows you the script. Press **Allow this exact script** only if you trust the library and understand the script. If the script changes later, Voltwren asks again. If you aren't sure, press **Don't allow** and look for another library.

### Check licences

If you plan to sell or give away what you make, build the project once, then press **Check licences**. Voltwren lists each library's licence. "Share your code" means you may have to publish your own code too. Treat the list as a starting point, and ask a lawyer before you sell anything that uses such a library.

### Use a text display without a library

Voltwren has its own helper for 16 × 2 text displays with an I2C adapter. You get it when you start from lesson 10, the **Room thermometer** sample, or **Text display** in the **Parts drawer**.

```cpp
#include "TextDisplay.h"

TextDisplay screen;

void setup() {
  screen.begin();
  screen.print("Hello");
  screen.at(0, 1);
  screen.print("Second line");
}

void loop() {
}
```

| C++ | MicroPython | What it does |
|---|---|---|
| `TextDisplay screen;` | `screen = TextDisplay(i2c)` | Makes the display. If yours doesn't answer at address 0x27, try `TextDisplay screen(0x3F);` or `TextDisplay(i2c, 0x3F)` |
| `screen.begin()` | Not needed | Wakes the display. Gives `false` if nothing answers |
| `screen.clear()` | `screen.clear()` | Wipes it |
| `screen.at(column, row)` | `screen.at(column, row)` | Chooses where to write. Columns are 0 to 15 and rows are 0 and 1 |
| `screen.print("text")` | `screen.write("text")` | Writes text or a number |

## Keep passwords out of your code

Put Wi-Fi passwords and keys in **Secrets**. Windows Credential Manager keeps them, so they don't go into your project folder, your backups or a shared file.

1. Open **Settings**, and find **Secrets**.
2. Type a name in capitals, such as `WIFI_PASSWORD`, and its value. Press **Save**.
3. Use the name in your code.

In C++:

```cpp
#include <WiFi.h>
#include "secrets.h"

void setup() {
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
}

void loop() {
}
```

In MicroPython:

```python
import network
import secrets

wifi = network.WLAN(network.WLAN.IF_STA)
wifi.active(True)
wifi.connect(secrets.WIFI_NAME, secrets.WIFI_PASSWORD)
```

You won't see `secrets.h` in your files. Voltwren adds it only while it builds or uploads.

The finished program on the board does hold the passwords. Someone who has your board and some skill can read them.

## Go back to an earlier version

Voltwren keeps a copy of the project each time you run or upload it, if something changed. It keeps the last 200.

- To go back to one, open **History** and press **Go back** beside it. Voltwren keeps your present version first, so you can undo this.
- To go back to one that worked, press **Go back to the last version that worked**. You can find this in **History** and in the **More** menu.
- To keep a copy now, press **Keep this version now**.

A tick marks the versions that worked. They ran for 5 seconds with no errors, passed a lesson's check, or went on a board. That doesn't prove the program did what you wanted.

## Move a project to another board

Choose **More > Copy for…** and the board you want. Voltwren makes a new project and leaves the old one alone.

- Between the Uno R3 and R4, the pins stay the same.
- Between other boards, you must choose the pins again, in the code and in the **Wiring** tab.

Next: [5. Plan and build the wiring](05-wiring.md)

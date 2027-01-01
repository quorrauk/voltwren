# 11. Fix problems

## Start with the button

Press **Why isn't it working?** at the top of the project. Voltwren checks these in order:

1. The cable, the driver and the board.
2. That the code builds.
3. Mistakes that build but still go wrong, such as `=` where you meant `==`.
4. That the board has your newest version.
5. That the pin list matches the code, and the voltages are safe.

![The results. A box says: Start here, line 9, one = stores a value. Below it, each check has a tick or a cross.](images/doctor.png)

Fix the first thing it finds, then press **Check again**. One fix often clears the rest. If you have no board, press **I only use the simulator**.

If it finds nothing wrong, it lists things to look at on your real circuit, because it can't see your wires.

## The board

| What you see | What to do |
|---|---|
| Windows can't see a board | Try another USB cable first, because many carry no data. Then try another USB socket |
| Windows needs a driver | [Install the driver](07-real-boards.md#install-a-driver) Voltwren names, then unplug the board and plug it back in |
| Another program is using the board | Close the Arduino IDE and any other serial window, then try again |
| Something is plugged in, but it did not answer | On an ESP32, hold BOOT and check again. On an Uno, unplug anything on pins 0 and 1 |
| The upload to an ESP32 never starts | Hold BOOT until the messages say "Writing" |
| The board was unplugged or stopped answering | Check both ends of the cable. If it happens when a motor or strip starts, give that part its own 5 V supply |
| "Uploaded. The board has not come back yet." | Press **Listen to the board** when Windows finds it again. If it doesn't, unplug it and plug it back in |

## The circuit

| What you see | What to check |
|---|---|
| Nothing works at all | Every part joins GND on the board. This is the most common mistake |
| An LED stays dark | It may be the wrong way round. The long leg goes towards the pin. Turn it round. This does it no harm |
| A button seems pressed all the time | Turn it a quarter turn on the breadboard. Two of its legs are always joined |
| A button gives random values | Use `INPUT_PULLUP` in `pinMode()` |
| A text display lights up but shows no letters | Turn the small screw on the back, which sets how dark the letters are. Then check SDA and SCL |
| An I2C part doesn't answer | SDA and SCL may be swapped. Check the power too. Some displays use address 0x3F and not 0x27 |
| A strip flickers on a 3.3 V board | Use a short wire for DIN. If that doesn't help, add a 74AHCT125 chip between the pin and the strip |
| A strip does nothing | Join the wire to the end marked DIN, not DOUT |
| The light on a XIAO or ESP32-C3 works backwards | That is how those boards are made. `LOW` turns it on |
| It works in the simulator but not for real | Use the [multimeter](06-simulator.md#use-the-multimeter) to compare the same points in both |
| Anything gets hot or smells | Pull out the USB cable at once. Look for bare metal touching, or 5V joined to GND |

## The serial monitor and graph

| What you see | What to do |
|---|---|
| Nothing appears | Add `Serial.begin(115200);` to `setup()`. With a real board, press **Listen to the board** |
| Scrambled text | Set **Speed** to the number in `Serial.begin()` |
| Text appears but no graph | Print lines such as `temp:21.5`, with nothing else on the line. Names start with a letter and have up to 24 characters |
| A seventh reading is missing | The graph draws up to 6 |

## Builds and downloads

| What you see | What to do |
|---|---|
| The first build takes minutes | It is downloading the board's tools. This happens once for each kind of board |
| The libraries could not be downloaded | Check the internet connection, then press **Run** again |
| The library file ... isn't here | [Add the library](04-code.md#add-a-library) that has that file |
| A library has a problem of its own | The library may not suit your board or its version may be broken. Remove it and try another |
| The build stops to show you a script | See [If a library wants to run a script](04-code.md#if-a-library-wants-to-run-a-script) |
| The program is too big for the Uno | An Uno R3 holds 32,256 bytes. Remove libraries you don't use, or move to a bigger board |
| You run out of disk space | The ESP32 tools take about 7 GB. To clear them, close Voltwren and delete `%LOCALAPPDATA%\app.voltwren.ide\tools`. Voltwren downloads them again when you next need them |

## Wi-Fi uploads

| What you see | What to do |
|---|---|
| The board didn't take the program | Check that it has power, is near your Wi-Fi, and is on the same network as this computer |
| Windows asks about Python and your network | Allow private networks only |
| The name ending in `.local` doesn't work | Use the numbers that the serial monitor showed |
| The board never joins the Wi-Fi | Check the name and password in **Secrets**. Most ESP32 boards need a 2.4 GHz network |
| It worked once and then stopped | Your last program may have left out the two wireless lines. Upload once with the cable |

## The app

| What you see | What to do |
|---|---|
| Windows protected your PC | Select **More info**, then **Run anyway**. The app has no Windows certificate yet |
| The check for a new version fails | If you have 0.4.0 or earlier, [install the newest version by hand](01-install.md#update). Otherwise, check the internet and try again later |
| NOT SAVED | Read the rest of the message. The disk may be full, or another program may have the file open. Don't close the project until it says **Saved** |
| You deleted a project by mistake | Open the Recycle Bin, right-click the folder and choose **Restore** |
| You broke code that worked | Choose **More > Go back to the last version that worked** |
| The passphrase doesn't open a backup | Check capitals and spaces, or use the recovery key |

## What the error messages mean

Voltwren turns these compiler messages into plain English. This table helps when you meet them somewhere else.

### Arduino C++

| The compiler says | It usually means |
|---|---|
| `expected ';' before ...` | A `;` is missing, often at the end of the line above |
| `expected '}' at end of input` | A `{` was never closed |
| `expected ')' before ...` | A round bracket is missing |
| `expected declaration before '}'` | There is one `}` too many, or a `{` is missing higher up |
| `expected unqualified-id before ...` | The line is outside `setup()` and `loop()`, or there is a stray symbol above it |
| `'...' was not declared in this scope` | The name is spelled differently, or you use it before you make it |
| `redefinition of ...` | You made the same name twice |
| `too few arguments to function ...` | The brackets need more values |
| `too many arguments to function ...` | The brackets hold too many values |
| `no matching function for call to ...` | The values are the wrong kind, or there are too many or too few |
| `...: No such file or directory` | A library is missing |
| `missing terminating " character` | A piece of text has no closing quote mark |
| `undefined reference to 'setup'` or `'loop'` | The sketch needs both functions, even if one is empty |
| `lvalue required as left operand of assignment` | You wrote `=` where you meant `==` |
| `assignment of read-only variable ...` | You made it with `const`, so it can't change |

### MicroPython

| Python says | It usually means |
|---|---|
| `IndentationError` | The spaces at the start of the line don't match the lines around it |
| `SyntaxError` | A `:`, bracket or quote mark is missing, here or on the line above |
| `NameError` | The name is spelled differently, or you use it before you make it |
| `ImportError` | There is no module with that name |
| `AttributeError` | The thing before the dot doesn't have what comes after it |
| `TypeError: unsupported types` | You joined text to a number. Use `str()` or `int()` |
| `IndexError` | You asked for an item past the end of a list. The first is number 0 |
| `ZeroDivisionError` | You divided by zero |
| `OSError: [Errno 19] ENODEV` | Nothing answered on the I2C wires |
| `MemoryError` | A list or a piece of text keeps growing |

### Mistakes that no compiler reports

**Why isn't it working?** looks for these in C++:

- `if (x = 3)`, which stores 3 and doesn't compare. Use `==`.
- A `;` straight after `if (...)` or `for (...)`.
- `Serial.print` with no `Serial.begin`.
- A pin you turn on but never set as an `OUTPUT`.
- A pin that goes on and off with no `delay` between.

## Ask for help

Open an [issue on GitHub](https://github.com/quorrauk/voltwren/issues). Anyone can read it, so leave out passwords, your Wi-Fi name and anything private. Include:

- the version number, from **Settings**
- your board
- what you did, and what you expected
- the exact message, copied from the screen or from **Build messages**

Next: [12. Boards, parts, limits and files](12-reference.md)

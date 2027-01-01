# 7. Use a real board

Automatic tests can't plug in a board, so this chapter describes what the app is built to do. See [What has been tested](README.md#what-has-been-tested).

## Which board have I got?

| Board | How to recognise it |
|---|---|
| **Arduino Uno** (R3) | Usually blue, with one long black chip. Copies look much the same |
| **Arduino Uno R4 WiFi** | The same shape, with a USB-C socket and a grid of small red lights. Choose this for a Freenove Control Board V5 WiFi too |
| **ESP32 dev board** | A long board with a metal box marked ESP32-WROOM |
| **XIAO ESP32-S3** | About the size of a thumbnail, with 7 pads on each side |
| **ESP32-C3 Super Mini** | A little longer than a XIAO, with 8 pads on each side |

Not sure? Plug it in and press **Check board**.

Voltwren doesn't know the ESP32-S2, C2, C5, C6, H2 or P4. It treats any ESP32-S3 as a XIAO, so on a bigger S3 board the pin names won't match.

## Check the board

1. Plug the board into the computer.
2. Press **Check it works** in the bar that appears, or **Check board** in a project.
3. Read the lines. Fix the first one with a cross, then check again.

![The result of a check. Cable: found on COM3. Driver: Windows calls it "Arduino Uno". Board: an Arduino Uno answered. It is ready.](images/check-board.png)

| Line | If it has a cross |
|---|---|
| **Cable** | Try another USB cable, then another USB socket. Many cables charge but carry no data |
| **Driver** | Install the driver. See below |
| **Port** | Another program is using the board. Close the Arduino IDE and any other serial window |
| **Board** | On an ESP32, hold the BOOT button and check again. On an Uno, unplug anything on pins 0 and 1 |

### Install a driver

A driver teaches Windows to talk to the USB chip on the board. **Check board** tells you which chip you have.

| Chip | Maker's site |
|---|---|
| CH340 | wch-ic.com |
| CP210x | silabs.com |
| FTDI | ftdichip.com |

1. Type the address into your browser yourself. General "driver download" sites often add unwanted programs.
2. Install the driver.
3. Unplug the board and plug it back in.

## Upload a program

1. Check the top of the **Wiring** tab for anything marked **Danger**.
2. If more than one board is plugged in, choose the port in the top bar.
3. Press **Upload**, or **Ctrl+Shift+Enter**.
4. Wait for "Uploaded. Your program is running on the board."

The first upload for each kind of board takes longer, while its tools download. If a **Danger** warning is open, Voltwren asks before it uploads.

If an ESP32 won't start uploading, hold its BOOT button until the messages say "Writing".

**If the board isn't the one in the project,** choose **More > Copy for…** and the board you have. Between an Uno R3 and R4, Voltwren offers a button that changes the project instead.

### MicroPython

MicroPython works on the original ESP32. The first time, Voltwren asks to put MicroPython on the board. This takes about a minute and wipes everything already on it. Press **Wipe it and carry on** if that is all right. Later uploads send only your files.

## Use the serial monitor

The serial monitor shows what your program prints, and sends it what you type. In C++, `setup()` needs this line first:

```cpp
Serial.begin(115200);
```

![The serial monitor, with Speed, Pause, Clear and Copy all above the text, and a box to type in below.](images/serial.png)

1. Press **Listen to the board**.
2. To send something, type it in the box and press **Send**. You can send up to 250 letters at a time, and Voltwren adds a new line at the end.
3. Press **Disconnect** to let go of the board.

| Control | What it does |
|---|---|
| **Speed** | Must match the number in `Serial.begin()`. Voltwren reads it from your code. Change it if the text is scrambled |
| **Pause** | Stops the text moving. The program carries on |
| **Clear** | Empties the box |
| **Copy all** | Copies the text |
| **Own window** | Opens the monitor in a separate window |

Lines such as `temp:21.5` also go on the [live graph](06-simulator.md#draw-a-live-graph).

This program reads what you type. Send `1` to turn the light on and `0` to turn it off:

```cpp
void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  if (Serial.available()) {
    char letter = Serial.read();
    if (letter == '1') {
      digitalWrite(LED_BUILTIN, HIGH);
    }
    if (letter == '0') {
      digitalWrite(LED_BUILTIN, LOW);
    }
  }
}
```

On a XIAO or an ESP32-C3 Super Mini the board's own light works backwards: `LOW` turns it on. The original ESP32 may not know the name `LED_BUILTIN`, so use pin 2 there.

## Copy the real board on the screen

The live twin shows your real board on the bench. Turn a real dial, and the one on the screen turns too.

1. Add your parts in the **Wiring** tab, with the right pins.
2. Open **Bench**, then **Live twin: copy my real board**.
3. Press **Add it to my code**. Voltwren adds a file called `twin.h`, and one line each in `setup()` and `loop()`.
4. Press **Upload**. The bench starts copying the board by itself.

- It works in C++, over the USB cable.
- It copies LEDs, buttons, dials, and light and temperature sensors.
- A long `delay()` makes it slow, because the board can't report while it waits.
- It shows what each pin is doing, not what the part is doing. If the screen shows an LED lit but the real one is dark, look at the LED and its wires, not at the code.

To stop using it, take `startTwin()` and `showTwin()` out of `main.ino`.

Next: [8. Wi-Fi uploads, talking boards and light shows](08-wireless-and-lights.md)

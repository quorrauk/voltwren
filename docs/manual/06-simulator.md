# 6. Use the simulator

The simulator runs your real program on your computer. You don't need a board, and you can't break anything.

## Run a program

1. Add your parts in the **Wiring** tab.
2. Press **Run**, or **Ctrl+Enter**.
3. Open the **Bench** tab.
4. Turn the dials, press the buttons and move the sliders. Your program sees the change.
5. Press **Stop**, or **Esc** in the editor.

Each part has a card that shows what it is doing. If you have a buzzer, tick **Play the buzzer's sound** to hear it. To hold a button with the keyboard, move to **Hold to press** and hold the **Space** bar.

## See the current

**Current in the wires** shows your wiring with moving dots. They go from + to GND. Faster, fatter dots mean more current.

![The wiring diagram with dots along the wires. Below it: Light sensor, about 0.0 mA. Night light, 13 mA.](images/current.png)

Voltwren works out the LED figures from the volts and the resistor. Figures marked "about" are typical for that kind of part. Signal wires carry almost nothing, so they have no dots.

## If a part burns out

Too much current went through it. In the simulator that costs nothing.

![A red box that says: Burnt out. Red LED burnt out: about 100 mA went through it, and it can take 20 mA. Put a 150 Ω resistor in line with it.](images/burnt.png)

1. Read the box. It says how much current there was and which resistor to use.
2. Open **Wiring** and change the resistor.
3. Press **Run** for a new part.

Voltwren works this out for LEDs and the pins that feed them. It doesn't check motors or batteries this way.

## Go back in time

The simulator remembers up to the last minute.

![The Rewind bar, 1.5 seconds back. It says that the night light came on, and what the program had printed.](images/rewind.png)

- Drag the **Rewind** bar to look at an earlier moment.
- Press **Change before** to jump to the last thing that changed, and **Change after** to go forwards.
- Press **Back to now** to catch up. The program keeps running while you look.

## Run one line at a time

Use this when a program does something you didn't expect.

1. Press **Step**, or **F10** in the editor. The program stops before its first line.
2. Say what you think the next line will do.
3. Press **Next line**, or **F10**.
4. Look at the table. It shows what each name holds now, and what it held before.
5. Press **Carry on** to run at full speed, and **Pause here** to stop again.

![Step mode. The editor marks line 11. The table shows that count holds 1 now and held 0 before.](images/step.png)

- It works only in the simulator. Your files and your board don't change.
- It doesn't stop inside libraries.
- The table shows the first 8 items of a list, and the first 40 letters of a piece of text.

## Draw a live graph

Print a name, a colon and a number. Voltwren draws it at the bottom of the bench.

In C++:

```cpp
void setup() {
  Serial.begin(115200);
}

void loop() {
  int light = analogRead(A0);
  Serial.print("light:");
  Serial.println(light);
  delay(50);
}
```

In MicroPython:

```python
print("light:%d" % light)
```

To draw several readings, put them on one line with commas between them, such as `temp:21.5,light:300`. The whole line must follow this pattern, or Voltwren treats it as ordinary text.

![A live graph of a dial going up and down, with Pause, Show, Save run and Table buttons.](images/graph.png)

| To | Do this |
|---|---|
| Stop the picture, but not the program | Press **Pause** |
| Zoom in | Drag across the graph |
| Zoom out | Double-click the graph, or press **Zoom out** |
| See a longer or shorter time | Choose it in **Show** |
| See the numbers | Press **Table**. It shows the last 50 |
| Keep the readings | Press **Save run** |
| Compare two saved runs | Choose both under **Compare**, then press **Compare** |

Voltwren saves runs as CSV files in the project's `runs` folder. They open in Excel. The graph also works with a real board.

## Use the multimeter

Practise here before you use a real one. It measures volts.

![The multimeter reads 5.00 V. The red probe is on the 5V pin and the black probe is on GND.](images/meter.png)

1. Press **Run**.
2. On the **Bench** tab, open **Multimeter**.
3. Choose **Move the black probe**, then click a GND point in the picture.
4. Choose **Move the red probe**, then click the point you want to measure.
5. Read the volts, and the line that explains them.

To compare it with your real circuit:

1. Put the black lead in the socket marked COM, and the red lead in the one marked V. Don't use the 10A socket.
2. Turn the dial to 20 in the DC volts part.
3. Touch the same two points. Don't let a probe touch two pins at once.
4. Type the reading next to **My meter says**. Voltwren tells you whether it is close enough, or what to look for.

Measure only circuits that run from USB or small batteries. Never measure anything that plugs into the wall.

## What the simulator can't do

| It can't copy | What to do |
|---|---|
| Wi-Fi and Bluetooth | Test those on the board. Short messages between two ESP32 boards do work. See [chapter 8](08-wireless-and-lights.md#make-two-boards-talk) |
| Parts that aren't in the parts list | Test those on the board |
| Loose wires, weak batteries and electrical noise | Use the multimeter on the real circuit |
| More than one distance sensor on an ESP32 | Try them one at a time |
| An Uno R4's own extras, such as its light grid | Test those on the board |

Three boards have a stand-in. The simulator builds the same code again for the board it knows:

| Your board | The simulator uses |
|---|---|
| Uno R4 WiFi | An Uno R3 |
| XIAO ESP32-S3 | An original ESP32, with the pins matched up |
| ESP32-C3 Super Mini | An original ESP32, with the pins matched up |

A program that works here can still need changes on a real board. Test anything that matters on the real thing.

Next: [7. Use a real board](07-real-boards.md)

# 5. Plan and build the wiring

The **Wiring** tab lists the parts in your project and the pin each one uses. The simulator, the diagram, the checks and the breadboard plan all use this list, so fill it in first.

![The workspace with the Wiring tab open. The code is on the left and the wiring diagram is on the right.](images/wiring.png)

## Add a part

1. Open the **Wiring** tab.
2. In **Add a part**, choose the part.
3. Choose a pin for each of its legs. The list shows only pins that can do the job.
4. Give it a name that means something to you, such as `Night light`.
5. Set its choices:
   - An LED has a colour and a resistor.
   - A strip has a number of lights.
   - Some modules have **Runs from**. Set it to the voltage you power the module with.

If your part isn't in the list, choose **Something else**. Voltwren checks its pin and voltage, but can't simulate it.

[Chapter 12](12-reference.md#parts) lists every part and what you can set.

## Read the checks

Voltwren compares the pin list with your code and your board, and shows what it finds at the top of the tab.

![A red box that says: Danger. Night light has no resistor. Without one it can burn out and harm the pin. Put a 150 Ω resistor in line with it.](images/warning.png)

| Label | What it means |
|---|---|
| **Danger** | It could damage a part or the board. Fix it before you plug anything in. Voltwren also asks before it uploads |
| **Fix** | It won't work as it is, such as a pin in the code with nothing wired to it |
| **Good to know** | It may cause trouble later, such as a pin that the board also uses when it starts |

"No problems found" means the list, the code and the voltages agree. It can't tell you whether the real wires are right.

## Use the diagram

![A wiring diagram. An Arduino Uno is on the left. Numbered wires join it to a button and three lights.](images/diagram.png)

Each wire has a number, a colour and a line pattern. **Connect it up**, below the diagram, lists the same numbers in words, with a box to tick for each wire.

Click a part to see the sums behind it.

## Build it on a breadboard

The **Wire it up** tab shows one leg or wire at a time.

![The Wire it up tab. A breadboard picture shows the parts so far, with Back, Done, next and Start again buttons above it.](images/wire-it-up.png)

1. Unplug the board.
2. Open **Wire it up**.
3. Do the step at the top. The picture marks where it goes.
4. Press **Done, next**.
5. At the end, check for bare metal touching other metal, and that nothing joins the red rail to the blue one.
6. Plug in the USB cable. If anything gets hot or smells, pull it out at once.

Voltwren keeps your place, so you can stop and come back. If you change the parts or pins, it starts again, because the holes may have moved.

**How a breadboard is joined.** In each column, holes a to e are joined, and so are f to j. The gap in the middle keeps the two halves apart. The long rails at the edges are joined along their length. On some longer breadboards the rails have a break halfway.

**Check your part's own labels.** The picture can't show every make. Some displays and sensors have their pins in a different order, so go by the names printed on yours.

If the parts don't all fit, Voltwren tells you which are missing from the picture. Use the wiring diagram for those.

## Understand the sums

To see how Voltwren works out the current, click an LED in the diagram, or open **Show the sums** on the bench.

![The sums for a red LED on 5 volts with a 220 ohm resistor. The answer is 14 milliamps, which is safe.](images/sums.png)

For a red LED on a 5 V pin with a 220 Ω resistor:

1. The LED keeps about 2 V, so the resistor gets 5 − 2 = 3 V.
2. The current is 3 V ÷ 220 Ω = 0.0136 A, which is about 14 mA.
3. An ordinary LED takes up to 20 mA, and an Uno R3 pin gives up to 20 mA comfortably. It is safe.

| Colour | Volts the LED keeps, about |
|---|---|
| Red, orange | 2.0 V |
| Yellow | 2.1 V |
| Green | 2.2 V |
| Blue, white | 3.0 V |

**Uno R4:** each pin gives only 8 mA, so use a 470 Ω resistor for an LED.

LEDs vary a little between makers, so your meter may read slightly differently.

## Power the bigger parts

- **One small servo** can run from the board's 5V pin. Two or more need their own 5 V supply.
- **Colour strips** can take 60 mA for each light at full white. A USB socket gives about 500 mA. Keep a strip dim, or give it its own 5 V supply.
- **When you use a second supply,** join its GND to the board's GND. Without that, the signal won't work.
- **12 V parts:** never join the 12 V to a pin on the board. Only the GNDs join.

## See what to buy

Open **Parts to buy** at the bottom of the tab. It lists the board, parts, resistors, breadboard and wires, with rough UK prices. They are guesses and not live prices.

## Guess the battery life

1. Open **Battery life** at the bottom of the tab.
2. Choose a battery.
3. Set how much of the time the parts are on.

The answer comes from typical figures, and real batteries often do worse. Test with your own before you rely on it. Read the note under the answer too. For example, four fresh ordinary AA batteries give 6 V, which is too much for a 5V pin.

## Print a build sheet

Choose **More > Print a build sheet…** for a paper copy of the parts, wires, diagram, sums and code. To keep it as a file, choose **Microsoft Print to PDF** as the printer.

## Start a circuit board in KiCad

KiCad is a free program for designing circuit boards (PCBs). Voltwren can save your wiring as a netlist, which is a file that lists your parts and which legs join. Where the parts go and how the tracks run is your own design, so the file leaves that out.

**This part is new.** Automatic tests check the file's format, but when this manual was written nobody had opened one in KiCad itself. Check every join before you rely on it.

1. Finish the **Wiring** tab. Voltwren makes the file from it.
2. Choose **More > Send to KiCad…**.
3. Press **Save the file**, and choose where. The file ends in `.net`.
4. In KiCad, open the PCB editor. Choose **File**, then **Import**, then **Netlist**, and pick the file.
5. Click to put the parts down. Thin lines show what must join.
6. Move the parts, then draw the tracks and the outline.

| Your board | What the file uses for it |
|---|---|
| Uno R3 or R4 | The Uno's own shape, so your PCB becomes a shield that plugs on top |
| XIAO ESP32-S3, ESP32-C3 Super Mini | Two rows of sockets |
| ESP32 dev board | One row of holes for wires, because makers put its pins in different places |

The file includes the resistors for LEDs and light sensors. It doesn't add a power supply.

**Before you order a board,** print the design on paper at full size and hold each real part against it. Modules that look alike can have their pins in a different order.

Next: [6. Use the simulator](06-simulator.md)

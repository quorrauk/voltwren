# 15. Circuits without a board

The **Circuits** page lets you build with batteries, switches, resistors, transistors and chips on the screen. There is no board and no code. Use it to try an idea, or an experiment from a book, before you get the real parts out.

![A circuit with two lights that take turns. Parts are listed on the left, the meter and its graph are below, and things to try are on the right.](images/circuits.png)

## Run a ready-made circuit

1. Open **Circuits**.
2. Choose one under **Ready to run**, such as **Light an LED**. It starts at once.
3. Click a switch to turn it on or off. Hold the mouse down on a push button.
4. Follow the suggestions in the **To try** tab.

The moving dots show the current. They go from + to −, and they move faster when there is more of it.

Some circuits say which experiment in *Make: Electronics*, third edition, they go with. They use the same idea. The drawing and the values are Voltwren's own, so the book's will differ.

Voltwren keeps nothing until you change something. Then it saves your copy under **Your circuits**.

## Build your own

1. Press **New circuit**.
2. Click a part in the list on the left, then click where it goes. Start with a **Battery**.
3. To draw a wire, press the mouse down on a dot or a leg, drag to another, and let go.
4. Click a part to change it. Choose its size, such as 470 Ω, or type any size and press **Set**.

| To do this | With the mouse | With the keyboard |
|---|---|---|
| Move a part | Drag it | Choose it, then press the arrow keys |
| Turn a part | **Turn** | **R** |
| Delete a part or wire | **Delete** | **Delete** |
| Add a part | Click it, then click a dot | Press **Enter** on it, move with the arrows, then **Enter** |
| Draw a wire | Drag from a dot | Choose **Wire**, press **Enter** at each end |
| Work a switch | Click it | Press **Enter** to choose it, then **Enter** again |
| Put a part back | | **Esc** |
| Undo, redo | **Undo**, **Redo** | **Ctrl+Z**, **Ctrl+Y** |

Wires that only cross don't join. To join them, end one of them on the other.

Voltwren saves as you go. Changing the circuit starts it again from the beginning.

## See what is happening

Click a part. The **This part** tab shows its voltage, current and power, and says what it is doing in words.

To measure between two places:

1. Press **Place the red probe**, then click a leg or a wire.
2. Press **Place the black probe**, then click another.
3. Read the voltage, and watch the graph.

**Time** slows the circuit down, or speeds it up. Slow it down to see things that happen too fast, such as the waves of a note. A circuit that changes thousands of times a second may run slower than real time. Voltwren tells you when it does.

If the circuit has a speaker or a buzzer, tick **Play the sound** to hear it.

## When something breaks

Parts burn out here much as they do for real. An LED with no resistor dies in a moment. Voltwren says which part broke and why. Press **Fit a new one** to replace it.

A warning about a short circuit means that a battery has an easy way back to itself. A real one would get hot.

## The snap kit

**New snap kit circuit** uses the pieces of a children's snap-on electronics set, with the codes that are printed on them, such as R1 and Q2. The **With a snap-on kit** list has some to start from.

![A snap kit circuit, with letters and numbers round the edge and the steps to build it on the right.](images/circuits-snap.png)

1. Get it working on the screen.
2. Open **Build it**.
3. Put each piece on the holes it names, such as B4 and B2, and tick it off. The batteries go in last.

If your base has fewer holes, start from a different one and keep the shape. Kits differ, so check the codes and values against your own kit's booklet. Pieces with a chip inside, such as music and alarm ones, aren't in Voltwren.

## Build it with real parts

**Build it** works for ordinary circuits too. It lists the parts you need, and every place where legs meet. On a breadboard, each of those places is one row.

- Put the battery in last. Take it out first if anything gets warm or smells.
- Use batteries only. Never connect any of these to the mains.

## What it can't show

Real parts vary. Two transistors with the same name can differ by half, and a capacitor can be 20% out. So expect real times, notes and currents to be near what you see here, but not the same. Voltwren also leaves out long wires, radio, and what heat does to parts over time.

## Where circuits are kept

Each one is a small file in the `My circuits` folder, inside your projects folder. Locked backups hold projects, not circuits, so copy this folder yourself if you want to keep it safe.

[Back to the contents](README.md)

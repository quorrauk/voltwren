# 8. Wi-Fi uploads, talking boards and light shows

The first two need an ESP32 board and Arduino C++.

## Upload over Wi-Fi

Use this to change the code in a finished project without opening it.

### Set it up once, with the cable

1. Choose **More > Upload over Wi-Fi…**. The **Wireless** tab opens.
2. If it says your Wi-Fi details are missing, press **Open Settings**. Under **Secrets**, save `WIFI_NAME` and `WIFI_PASSWORD`. Then go back to the project.
3. Press **Add them for me**. Voltwren adds a file called `wireless.h`, and one line each in `setup()` and `loop()`.
4. Press **Upload**.
5. Wait for the serial monitor to say "Wireless uploads are ready at", with an address. Write the address down.

### Send new code

1. Open the **Wireless** tab.
2. Check the board's address. It is a name that ends in `.local`, or the numbers from the serial monitor.
3. Press **Upload over Wi-Fi**.

If Windows asks about Python and your network, allow private networks only.

### Keep in mind

- **Keep both lines in your code.** If you send a program without them, you need the cable again.
- The computer and the board must be on the same Wi-Fi. Most ESP32 boards use 2.4 GHz only.
- A program with long delays is slow to answer.
- New code restarts the board. Take off anything you wear, and hold still anything that moves.
- Voltwren makes a random password, so other people on your Wi-Fi can't send code to your board. The program itself isn't encrypted on the way. If it holds something private, use the cable.

## Make two boards talk

Two ESP32 boards can send each other short messages by radio, with no router. For example, a button on a bracelet can light up a necklace.

### Try it in the simulator

1. Open any C++ project for an ESP32 board.
2. Choose **More > Two boards talking…**.
3. Press **Make a bracelet and a necklace**. You get two projects that already work.
4. Press **Run both**.
5. Hold the button on one board. The light on the other comes on.
6. Tick **Move them too far apart to hear each other**, and try again. This shows what your program does when a message gets lost.

### Add it to your own project

1. Choose **More > Two boards talking…**, then press **Add it to this project**.
2. Do the same in the other board's project.
3. Use these in your code:

| Write this | What it does |
|---|---|
| `startTalking("my-props");` | Goes once in `setup()`. Boards with the same group name hear each other. Use up to 20 letters |
| `sendMessage("hello");` | Sends one line of up to 100 letters to every board in the group |
| `String got = nextMessage();` | Gives the oldest message you haven't read, or `""` if there is none |

Call `nextMessage()` in one place only. Each message comes out once.

### On real boards

1. Upload each project to its own board. Label the boards, so you don't mix them up.
2. Check that the group name is the same on both.

Messages can get lost, and nothing tells you. They aren't secret either: anyone nearby with an ESP32 could read them or send their own. Don't rely on them for anything that keeps someone safe. The simulator can't show you how far the radio reaches.

## Design a light show

Paint a pattern for a WS2812 (NeoPixel) colour strip, and Voltwren writes the code. This works on every board, in C++ and MicroPython.

![The Lights tab, with the number of lights, brightness, patterns, colours, a preview and the first step.](images/lights.png)

1. Choose **More > Design a light show…**.
2. Set **Lights**, the **DIN pin** and the **Brightness**. Read the line below them, which says how much current the strip may take.
3. Choose a pattern under **Start from**, or paint your own. Each row is a step in time, and each square is one light. Choose a colour, then click or drag.
4. Set how long each step lasts, in milliseconds. 1000 is one second. Tick **Fade in** to blend from the step before.
5. Press **Play a preview**.
6. Press **Put it in this project**, or **Make a new project with it**.
7. Press **Run**.

| Button on a step | What it does |
|---|---|
| **Fill** | Paints every light in the chosen colour |
| **Copy** | Adds the same step again |
| **Copy, moved along** | Adds the same step, with every light moved one place. Good for chasing lights |
| **Remove** | Deletes the step |

### See it as a prop

Under the preview, choose a shape in **Show it as**: a bracelet, a visor, a chest reactor, a necklace, a ring or a square panel. The little 1 marks the first light, which is the one your DIN wire reaches first. **Big view** fills the screen.

The same choice is on the strip's card in the **Bench** tab, where your real program lights it. Voltwren remembers it with the project. It changes only the picture, not your code.

![The Lights tab, with the strip drawn as a chest reactor.](images/prop.png)

A show can have up to 60 lights and 60 steps. To change it later, open the **Lights** tab, then press **Update the show in this project**.

The show plays while the rest of your program runs, as long as your loop has no long delay in it. If your code already runs the strip, take that code out, because the two would fight over the lights.

**Avoid flashing the whole strip more than 3 times a second.** Fast flashing can cause a seizure in some people.

Next: [9. Tutorials, lessons, puzzles and ready-made projects](09-learn.md)

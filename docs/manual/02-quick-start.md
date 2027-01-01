# 2. Quick start

This chapter has two parts. The first needs only your computer. The second needs a board and a USB cable.

## Part 1: blink a light in the simulator

### Run a lesson

1. Open **Learn**.
2. Under **Lessons, explained line by line**, choose **1. Make a light blink**. The code opens on the left, and the **Lesson** tab explains it on the right.
3. Press **Run**. The first time, Voltwren downloads the tools for the Uno. This takes a few minutes, and happens once.
4. Open the **Bench** tab. The LED goes on and off.
5. In the code, change one `delay(...)` number to `100`.
6. Press **Run** again. The blink changes.
7. Open the **Lesson** tab and press **Check my work**. Voltwren runs the program and tells you whether it did what the lesson asks.

### Make your own project

Now build the same thing yourself, with a light on a pin you choose.

1. Press **All projects**, then **New project**.
2. Type a name, such as `Desk lamp`.
3. Choose **Arduino Uno** and **Arduino C++**.
4. Press **Make it**.

![The New project form, with a name box, five boards and two languages.](images/new-project.png)

5. Open the **Wiring** tab.
6. In **Add a part**, choose **LED light**.
7. Next to **long leg**, choose pin **9**. Leave the resistor at 220 Ω.
8. Replace the code with this:

   ```cpp
   const int LAMP = 9;

   void setup() {
     pinMode(LAMP, OUTPUT);
   }

   void loop() {
     for (int bright = 0; bright <= 255; bright = bright + 5) {
       analogWrite(LAMP, bright);
       delay(20);
     }
   }
   ```

9. Check the top of the **Wiring** tab. It says "No problems found. The pin list matches your code."
10. Press **Run** and open the **Bench** tab. The LED fades up, then starts again.
11. Press **Stop** when you have finished.

You don't need to save. Voltwren saves as you type.

### See what a mistake looks like

1. Delete the `;` at the end of `delay(20);`.
2. Press **Run**.

Voltwren underlines the line and says what is missing. Put the `;` back and run it again.

![The editor underlines line 9. The message below says: You're missing a semicolon at the end of line 9.](images/mistake.png)

## Part 2: blink the light on a real board

The first-run guide takes you through this, one step at a time. It uses the light that is already on the board, so you need no other parts.

1. On the **Projects** page, press **First-run guide**.
2. Set the text size and colours, then press **Next**.
3. Choose your board. Not sure which it is? See [Which board have I got?](07-real-boards.md#which-board-have-i-got)
4. Take everything off the board and plug it in. Press **Find my board**.
5. If a line has a cross, do what it says and press **Find my board** again. Try another USB cable first. Many cables charge but carry no data.
6. Press **Put it on my board**. The first time takes longer, while the tools download.
7. Look at the light on the board. If it blinks, press **Yes, it blinks**. If not, press **No, help me find out why**.
8. Press **Change it and send it**. The light should blink five times as fast, which shows that the board runs your program.

## Where to go next

- To learn to code and to use all of Voltwren, open **Learn** and start with **1. Hello, world**. You type each line yourself. See [Build it yourself](09-learn.md#build-it-yourself).
- To build something useful now, open **Ready-made projects**. Choose one, press **Run**, then follow **Wire it up**.
- To practise finding faults, open **Fix the Bug**.

Next: [3. The screens](03-screens.md)

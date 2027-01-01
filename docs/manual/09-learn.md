# 9. Tutorials, lessons, puzzles and ready-made projects

You can do everything in this chapter in the simulator, with no board.

## Build it yourself

These eleven tutorials start with an empty page and end with you knowing your way round all of Voltwren. You type every line. They use Arduino C++, and work with any board.

You don't need a board or any parts. A few steps are about a real board, and you can skip those.

![A tutorial. The editor is on the left. On the right, the Build it yourself tab shows the program, with the new lines marked, and what each one does.](images/build-it-yourself.png)

1. Open **Learn**. **Build it yourself** is the first list. Start with **1. Hello, world**.
2. Give the project a name.
3. Choose a board. If you have none, choose **Arduino Uno**.
4. Press **Make my project**. The steps are in the **Build it yourself** tab.
5. Do each step, then press **Next**.

| Kind of step | What to do |
|---|---|
| Add a part | Press **Open Wiring**, add the part and set its pin. Or press **Add it for me** |
| Type some lines | Type the marked lines in the editor. Read what each one does |
| Guess and run | Choose what you think will happen, press **Run**, and watch. Voltwren then explains what happened |
| Use a tool | Follow the steps. Voltwren ticks most of them when you have done them |

- If you type a line and no tick appears, press **Check my typing**. It gives the line and what is wrong. Capital letters, brackets and semicolons matter. Spaces and blank lines don't.
- If you get stuck, press **Type it for me**.
- Voltwren keeps your place. To carry on later, open the project again.

| Tutorial | What you do | What you learn |
|---|---|---|
| 1. Hello, world | The first program everyone writes. The board says hello, in words you typed. It needs no parts. | Typing code, Run, the serial monitor |
| 2. Your first light | Start with nothing. Add a light, then write the program that blinks it. | Parts, typing code, Run |
| 3. Listen to the board | Make the board talk to you, draw a graph, and answer it back. | Serial monitor, graph, saving a run |
| 4. Ask a question with a button | The board listens to a button and decides what to do. | Inputs, if and else |
| 5. Turn a dial, fade a light | Read a number from the real world and turn it into brightness. | Analogue pins, map, the graph, multimeter, current |
| 6. Find out what went wrong | Break a program on purpose, then use each tool that finds faults. | Mistakes, "Why isn't it working?", Step, Rewind, History |
| 7. Use a library | Add code that someone else wrote, and run a colour light strip with it. | Libraries, colour strips, for loops, light shows |
| 8. Write your own instructions | Give a job a name, then use it again and again. | Functions, more than one file |
| 9. Do two things at once | Blink one light while a button works another, with no waiting. | millis(), state |
| 10. Put it on a real board | Wire it, check it, upload it and listen to it. No board yet? Read it through and skip what needs one. | Wire it up, Check board, Upload, listening, live twin |
| 11. Keep it, share it, find anything | Look after your work, and get around Voltwren quickly. | Notes, log, sharing, printing, backups, search, settings |

## Lessons

These have the code written already, and explain it. There is a course in Arduino C++ and a shorter one in MicroPython.

![A lesson. The code is on the left. On the right, the Lesson tab explains each line.](images/lesson.png)

1. Open **Learn** and choose a lesson.
2. Read what each line does in the **Lesson** tab. Press a line there to find it in the editor.
3. Press **Run**, and try the parts on the **Bench**.
4. Do the changes under **Now try this**.
5. Press **Check my work**. Voltwren runs your code, works the parts for you and looks at what happens.

If you open a lesson again, you can carry on where you stopped or start again. Voltwren keeps the old one.

### Arduino C++ on an Uno

| Lesson | What it is about |
|---|---|
| 1. Make a light blink | Your first program. It turns a light on, waits, turns it off, waits, and does that for ever. |
| 2. Remember a number | A variable is a box with a name that holds a number. Here it makes the blink slower each time. |
| 3. Use a button | The board can listen as well as act. The light is on while you hold the button. |
| 4. Send messages and draw a graph | Your board can talk to the computer. Print a name and a number, and Voltwren draws it live. |
| 5. Fade a light with a dial | Turn a dial and the light gets brighter. You learn how to change one range of numbers into another. |
| 6. Count with a loop | A "for" loop repeats something a set number of times. This one makes a light breathe. |
| 7. Play a tune | Make your own instruction, called a function, and use it to play notes. |
| 8. Measure the temperature | Turn a sensor's voltage into degrees, and see the temperature on a live graph. |
| 9. Measure distance with sound | The sensor clicks and listens for the echo, the way a bat does. The time tells you how far away something is. |
| 10. Write on a display | Show words and numbers on a small screen, so your project works without a computer. |

### MicroPython on an ESP32

| Lesson | What it is about |
|---|---|
| Python 1. Make a light blink | The first program again, this time in MicroPython on an ESP32. Python uses fewer symbols. |
| Python 2. Use a button | The light is on while you hold the button. |
| Python 3. Graph the temperature | Read a sensor and draw it live. |
| Python 4. Fade with your own function | Make a new instruction with "def", and use it to make a light breathe. |

## Ready-made projects

These open with the wiring and code done.

### For any board

1. Open **Ready-made projects**.
2. Choose your board in **My board**.
3. Choose a project.
4. Press **Run** to try it, then open **Wire it up** to build it.

| Project | What it does |
|---|---|
| Night light | Comes on when the room gets dark, and goes off when it is light again. |
| Reaction game | Wait for the light, then press the button as fast as you can. It tells you your time. |
| Traffic lights | Three lights in the UK order. Press the button to cross the road. |
| Mood lamp | Turn a dial to slide a colour strip through every colour. |
| Electronic dice | Press the button to roll. One to six lights come on. |
| Keep-out alarm | Beeps and flashes when something comes closer than 20 cm. |
| Wave-your-hand instrument | Shade a light sensor with your hand to slide the note up and down. |
| Too hot, too cold | A blue light when it is cold, green when it is right, and red when it is hot. |

### Explained line by line

Each of these is for one board: an Uno for C++, or an ESP32 for MicroPython.

| Project | What it does |
|---|---|
| Light theremin | An instrument you play without touching it. Wave your hand over a light sensor and the note slides up and down. It needs only a light sensor, a resistor and a buzzer. |
| Light theremin in Python | The same instrument for an ESP32, in MicroPython. |
| Reaction timer game | Wait for the light, then hit the button as fast as you can. It tells you your time. |
| Parking sensor | Beeps faster as something gets closer, like a car reversing. |
| Room thermometer | Shows the temperature, and the highest it has been, on a small screen. |
| Point with a servo | A servo copies the angle of a dial. The start of a robot arm, a barrier or a pet feeder. |
| Night light in Python | Comes on by itself as the room gets dark, and gets brighter the darker it is. |
| Rainbow light strip | A rainbow that slides along a strip of colour lights. The dial sets how bright it is. The same code works for a ring or a panel. |
| Light meter on a small screen | Shows how bright the room is, with a number and a bar, on a sharp little OLED screen. |
| Spirit level with lights | Tilt the motion sensor and a light slides along the strip, like the bubble in a spirit level. It turns green when it is level. |
| Chasing lights in Python | One light runs up and down a colour strip and leaves a tail, in MicroPython. |

## Fix the Bug

Each program has one wrong line. There are 10 in C++ and 3 in MicroPython.

1. Open **Fix the Bug** and choose a puzzle.
2. Read **What goes wrong**, then press **Run** and watch it happen.
3. Find the wrong line and fix it.
4. Press **Check my work**.

Stuck? Press **Give me a hint**. Hints come one at a time. After the last one, you can see the answer.

## Parts drawer

### Start from a part

1. Open **Parts drawer**.
2. Choose your board in **My board**.
3. Choose a part. Voltwren makes a project with wiring and code for it, and you change it from there.

If you use the Sparkbench app, press **Use my Sparkbench parts file…** to see only the parts you own. The file stays on your computer.

| Part | What the code does |
|---|---|
| RGB LED (4 legs) | Mixes red, green and blue into different colours. |
| Colour LED strip (WS2812, NeoPixel) | Sends one coloured light along the strip. |
| LED | Fades the light up and down. |
| Push button or switch | Counts each press. |
| Joystick | Prints which way you push it, for the graph. |
| Dial (potentiometer) | Shows how far you turn it, as a percentage. |
| Light sensor (LDR) | Shows how bright the room is. |
| Thermistor (10 kΩ) | Works out the temperature from a thermistor. |
| Temperature sensor (TMP36) | Shows the temperature in °C. |
| Temperature and humidity sensor (DHT11) | Shows the temperature and how damp the air is. |
| Distance sensor (HC-SR04) | Measures how far away something is. |
| Active buzzer | Beeps twice, then rests. |
| Passive buzzer | Plays a short tune. |
| Small servo (SG90, MG90S) | Swings the arm from one side to the other. |
| Text display (LCD 16 × 2, I2C) | Shows a message and counts the seconds. |
| OLED screen (128 × 64, I2C) | Shows a message and counts the seconds. |
| Motion sensor (MPU-6050) | Shows how it tilts, for the graph. |
| PIR sensor (HC-SR501) | Tells you when someone moves. |
| Touch sensor (TTP223) | Tells you when you touch it. |
| Infrared obstacle sensor | Tells you when something is close. |
| Hall sensor (magnet switch) | Tells you when a magnet is near. |
| Slot sensor (light gate) | Tells you when something is in the slot. |
| Sound sensor | Shows how loud it is, for the graph. |

Some of these parts aren't in the simulator, so test them on a board.

### See what you can build

Under **What can I build?**, tick the board and parts you have. Voltwren lists the lessons and projects you can build now, and the ones where you are one thing short.

## Badges

| Badge | How to earn it |
|---|---|
| Hello, world | Type your first program in Build it yourself. |
| Back to front | Finish every Build it yourself tutorial. |
| First light | Finish "Make a light blink", in either language. |
| Good listener | Finish a button lesson. |
| Graph maker | Save a run of readings. |
| Bug spotter | Fix your first bug. |
| Bug hunter | Fix five bugs. |
| Nothing gets past you | Fix every bug. |
| Hands-free musician | Finish a light theremin. |
| Off the screen | Upload to a real board. |
| Inventor | Write in an invention log. |
| Two languages | Finish a lesson in Arduino C++ and one in Python. |
| Graduate | Finish every lesson in Learn. |

Next: [10. Keep and share your work](10-keep-and-share.md)

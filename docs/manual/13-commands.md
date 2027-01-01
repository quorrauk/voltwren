# 13. Command reference

These are the commands that Voltwren explains inside the app. To see one while you work, rest the mouse on the word, or put the cursor on it and press **F1**.

Arduino C++ and MicroPython both have many more commands than this. You can use those too. Voltwren runs real compilers, so a command that isn't in this list still works.

## Arduino C++

| Write this | What it does | Example | Tip |
|---|---|---|---|
| `void setup() { }` | Runs once when the board gets power. Put things here that you only need to do at the start. |  |  |
| `void loop() { }` | Runs again and again until you take the power away. Most of your program goes here. |  |  |
| `pinMode(pin, mode)` | Tells a pin whether to send power (OUTPUT) or to listen (INPUT or INPUT_PULLUP). Do this once, in setup(). | `pinMode(13, OUTPUT);` | Use INPUT_PULLUP for buttons. |
| `digitalWrite(pin, value)` | Turns a pin on (HIGH) or off (LOW). | `digitalWrite(13, HIGH);` |  |
| `digitalRead(pin)` | Asks whether a pin is on (HIGH) or off (LOW). | `if (digitalRead(2) == LOW) { }` | With INPUT_PULLUP, a pressed button reads LOW. |
| `analogRead(pin)` | Measures a voltage and gives a number: 0 to 1023 on an Uno, 0 to 4095 on an ESP32. | `int dial = analogRead(A0);` |  |
| `analogWrite(pin, 0 to 255)` | Switches a pin on and off very fast, so a light looks dimmer. 0 is off and 255 is fully on. | `analogWrite(9, 128);` | On an Uno, only pins 3, 5, 6, 9, 10 and 11 can do this. |
| `delay(milliseconds)` | Waits. 1000 is one second. The board does nothing else while it waits. | `delay(500);` | To do two things at once, use millis() instead. |
| `delayMicroseconds(us)` | Waits for a very short time, counted in millionths of a second. | `delayMicroseconds(10);` |  |
| `millis()` | Tells you how many milliseconds have passed since the board started. Use it as a stopwatch. | `if (millis() - last > 1000) { last = millis(); }` | Keep the answer in an "unsigned long". |
| `micros()` | Like millis(), but counts in millionths of a second. |  |  |
| `Serial.begin(115200)` | The line between the board and your computer. Open it once in setup(), then print to it. | `Serial.println("Hello");` | The number must match the speed in the serial monitor. |
| `Serial.begin(speed)` | Starts something up. For Serial, the number is the speed, in bits a second. | `Serial.begin(115200);` |  |
| `Serial.print(thing)` | Sends text or a number and stays on the same line. | `Serial.print("temp:");` |  |
| `Serial.println(thing)` | Sends text or a number, then starts a new line. "name:number" lines are drawn on the live graph. | `Serial.println(value);` |  |
| `Serial.available()` | Tells you how many letters have arrived from the computer and are waiting to be read. | `while (Serial.available()) { char c = Serial.read(); }` |  |
| `Serial.read()` | Takes one waiting letter from the computer. | `char letter = Serial.read();` |  |
| `map(value, low, high, newLow, newHigh)` | Changes a number from one range to another. It only gives whole numbers. | `int bright = map(dial, 0, 1023, 0, 255);` | It does not stop at the ends. Use constrain() if the value can go outside. |
| `constrain(value, low, high)` | Keeps a number between two limits. | `speed = constrain(speed, 0, 255);` |  |
| `min(a, b)` | Gives the smaller of two numbers. |  |  |
| `max(a, b)` | Gives the bigger of two numbers. |  |  |
| `abs(number)` | Takes away a minus sign: abs(-5) is 5. |  |  |
| `random(low, high)` | Picks a number at random. It can be "low" but never "high". | `int dice = random(1, 7);` | Call randomSeed(analogRead(A5)) in setup(), or you get the same numbers each time. |
| `randomSeed(number)` | Sets where the random numbers start. | `randomSeed(analogRead(A5));` |  |
| `tone(pin, note, length)` | Plays a note on a buzzer. The note is in waves a second: 440 is A. The length is optional. | `tone(8, 440, 200);` | An Uno can only play one note at a time. |
| `noTone(pin)` | Stops the note. | `noTone(8);` |  |
| `pulseIn(pin, HIGH, give_up)` | Times how long a pin stays HIGH or LOW, in millionths of a second. Gives 0 if nothing happens in time. | `long t = pulseIn(10, HIGH, 30000);` |  |
| `attachInterrupt(digitalPinToInterrupt(pin), function, FALLING)` | Runs a function the moment a pin changes, whatever else the program is doing. |  | Keep that function very short, with no delay() and no printing. |
| `int name = 0;` | A box for a whole number. On an Uno it holds −32,768 to 32,767. | `int count = 0;` | For bigger numbers, use long. |
| `long name = 0;` | A box for a bigger whole number, up to about 2 billion. |  |  |
| `unsigned long name = 0;` | Means "no minus numbers", which leaves room for bigger ones. Use "unsigned long" for time. |  |  |
| `float name = 0.0;` | A box for a number with a decimal point. | `float volts = 3.3;` |  |
| `bool name = false;` | A box for true or false. | `bool isOn = false;` |  |
| `char name = 'a';` | A box for one letter, in single quote marks. |  |  |
| `String name = "text";` | A box for text, in double quote marks. | `String mood = "happy";` | On an Uno, use it sparingly: it has very little memory. |
| `const int NAME = 1;` | Means the value never changes. If you try to change it, the build stops and tells you. |  |  |
| `void name() { }` | Means a function does its job and gives nothing back. |  |  |
| `if (question) { }` | Runs the lines in { } only when the answer is yes. | `if (temp > 30) { fanOn(); }` | Compare with two equals signs: ==. |
| `if (question) { } else { }` | Runs its lines when the answer to the "if" was no. |  |  |
| `for (int i = 0; i < 10; i++) { }` | Repeats a set number of times. The three parts are: where to start, when to keep going, and what to change each time. | `for (int i = 0; i < 3; i++) { blink(); }` |  |
| `while (question) { }` | Repeats for as long as the answer is yes. | `while (digitalRead(2) == HIGH) { }` |  |
| `return value;` | Leaves a function, and hands back an answer if there is one. |  |  |
| `break;` | Leaves a loop early. |  |  |
| `HIGH` | On: 5 volts on an Uno, 3.3 volts on an ESP32. |  |  |
| `LOW` | Off: 0 volts. |  |  |
| `pinMode(pin, OUTPUT)` | Sets a pin to send power out. |  |  |
| `pinMode(pin, INPUT)` | Sets a pin to listen. |  | With nothing connected, it gives random values. For a button, use INPUT_PULLUP. |
| `pinMode(pin, INPUT_PULLUP)` | Sets a pin to listen, and holds it at HIGH until something joins it to GND. Made for buttons. |  |  |
| `LED_BUILTIN` | The pin of the small light on the board itself. On an Uno it is pin 13. |  |  |
| `#include <Name.h>` | Brings in extra commands from a library or another file. | `#include <Servo.h>` |  |
| `#define NAME 5` | Swaps a name for something else before the program is built. |  | const int does the same job and catches more mistakes. |
| `Wire.begin()` | Talks to parts over two wires, called I2C. Many displays and sensors use it. |  |  |
| `Servo name;` | Controls a servo motor. Needs `#include <Servo.h>`. | `arm.attach(9); arm.write(90);` |  |
| `servo.attach(pin)` | Tells a servo which pin its signal wire is on. |  |  |
| `servo.write(angle)` | Turns a servo to an angle from 0 to 180. | `arm.write(90);` |  |
| `ledcAttach(pin, speed, bits)` | ESP32 only. Gets a pin ready to fade, with full control of speed and steps. | `ledcAttach(5, 5000, 8);` |  |
| `ledcWrite(pin, value)` | ESP32 only. Sets how much of the time the pin is on. | `ledcWrite(5, 128);` |  |
| `WiFi.begin(name, password)` | ESP32 only. Joins your Wi-Fi. | `#include "secrets.h"`<br>`WiFi.begin(WIFI_NAME, WIFI_PASSWORD);` | Keep the password in Voltwren's Secrets, never in your code. The simulator has no Wi-Fi. |

## MicroPython

| Write this | What it does | Example | Tip |
|---|---|---|---|
| `import name` | Brings in a set of extra commands. | `import time` |  |
| `from name import thing` | Brings in just the commands you name. | `from machine import Pin` |  |
| `Pin(number, Pin.OUT)` | Gets a pin ready to use. Pin.OUT sends power. Pin.IN listens. | `light = Pin(2, Pin.OUT)` | For a button, use Pin(4, Pin.IN, Pin.PULL_UP). |
| `pin.value()` | Reads a pin: 1 is on and 0 is off. With a number in the brackets, it sets the pin. | `if button.value() == 0:` |  |
| `pin.on()` | Turns a pin on. |  |  |
| `pin.off()` | Turns a pin off. |  |  |
| `ADC(Pin(34), atten=ADC.ATTN_11DB)` | Measures a voltage on a pin. | `dial = ADC(Pin(34), atten=ADC.ATTN_11DB)` | Use pins 32 to 39. The others stop working while Wi-Fi is on. |
| `sensor.read()` | Gives a number from 0 to 4095. |  |  |
| `sensor.read_u16()` | Gives a number from 0 to 65535. This works the same on every MicroPython board. |  |  |
| `sensor.read_uv()` | Gives the voltage, in millionths of a volt. |  |  |
| `PWM(Pin(5), freq=1000, duty_u16=0)` | Switches a pin on and off very fast, to dim a light, play a note or move a servo. | `lamp = PWM(Pin(5), freq=1000, duty_u16=0)` |  |
| `pwm.duty_u16(0 to 65535)` | Sets how much of the time the pin is on. 65535 is all the time. | `lamp.duty_u16(32768)` |  |
| `pwm.freq(times_a_second)` | Sets how many times a second the pin switches. For a buzzer, this is the note. | `buzzer.freq(440)` |  |
| `I2C(0, scl=Pin(22), sda=Pin(21))` | Talks to displays and sensors over two wires. | `i2c = I2C(0, scl=Pin(22), sda=Pin(21))`<br>`print(i2c.scan())` | scan() lists the address of everything that answers. |
| `sleep(seconds)` | Waits. You can use a decimal, such as 0.5. | `sleep(0.5)` |  |
| `sleep_ms(milliseconds)` | Waits. 1000 is one second. | `sleep_ms(200)` |  |
| `time.ticks_ms()` | A stopwatch in milliseconds. Compare two readings with time.ticks_diff(now, before). | `if time.ticks_diff(time.ticks_ms(), last) > 1000:` |  |
| `print(thing)` | Sends text or a number to the serial monitor. "name:number" lines are drawn on the live graph. | `print("temp:%.1f" % temp)` |  |
| `input("Question? ")` | Waits for you to type a line in the serial monitor. | `name = input("Name? ")` |  |
| `while question:` | Repeats the lines below it for as long as the answer is yes. "while True:" repeats for ever. | `while True:` | Don't forget the colon, and four spaces in front of each line inside. |
| `for i in range(10):` | Repeats once for each item. range(10) counts from 0 to 9. | `for i in range(3):` |  |
| `range(start, end, step)` | Counts from start up to end, but never reaches end. | `range(0, 100, 5)` |  |
| `if question:` | Runs the lines below it only when the answer is yes. | `if temp > 30:` |  |
| `elif question:` | Asks another question when the one above was no. |  |  |
| `else:` | Runs when every question above was no. |  |  |
| `def name(needs):` | Makes a new instruction of your own, called a function. | `def blink(times):` |  |
| `return value` | Leaves a function and hands back an answer. |  |  |
| `True` | Yes. The opposite is False. |  |  |
| `False` | No. The opposite is True. |  |  |
| `try:`<br>`    ...`<br>`except OSError:` | Tries something that may go wrong. If it does, the lines under "except" run and the program carries on. |  |  |
| `except OSError:` | What to do when something in the "try" above went wrong. |  |  |
| `str(number)` | Turns a number into text, so you can join it to other text. | `"count:" + str(n)` |  |
| `int(thing)` | Turns text or a decimal into a whole number. | `int("42")` |  |
| `len(thing)` | Counts the letters in text, or the items in a list. |  |  |
| `machine.time_pulse_us(pin, 1, give_up)` | Times how long a pin stays on, in millionths of a second. A distance sensor needs it. |  |  |
| `pin.irq(handler=function, trigger=Pin.IRQ_FALLING)` | Runs a function the moment a pin changes. |  | Keep that function very short. |
| `network.WLAN(network.WLAN.IF_STA)` | Joins your Wi-Fi. | `import network, secrets`<br>`wifi = network.WLAN(network.WLAN.IF_STA)`<br>`wifi.active(True)`<br>`wifi.connect(secrets.WIFI_NAME, secrets.WIFI_PASSWORD)` | Keep the password in Voltwren's Secrets, never in your code. The simulator has no Wi-Fi. |

Next: [14. Words used in this manual](14-words.md)

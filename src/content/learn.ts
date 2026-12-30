import type { Part } from '../model/types';
import { duties, goal, longestOn, near, pinAt, readings, switches } from './goals';
import type { Lesson } from './types';

export const P = (id: string, kind: string, name: string, pins: string | Record<string, string>, options?: Record<string, string>): Part =>
  ({ id, kind, name, pins: typeof pins === 'string' ? { signal: pins } : pins, ...(options ? { options } : {}) });

export const LEARN: Lesson[] = [
  {
    id: 'learn-blink', set: 'learn', title: '1. Make a light blink', board: 'uno', lang: 'cpp',
    intro: 'Your first program. It turns a light on, waits, turns it off, waits, and does that for ever.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'red' })],
    code: `
const int LIGHT = 13;          ~ Gives pin 13 a name. "int" means a whole number. "const" means it never changes. Now you can write LIGHT instead of remembering 13.

void setup() {                 ~ setup() runs once, when the board gets power. The curly bracket { opens the list of things to do.
  pinMode(LIGHT, OUTPUT);      ~ Tells the board this pin will send power out. Without it, the light stays dim or off.
}                              ~ Closes setup(). Every { needs its own }.

void loop() {                  ~ loop() runs again and again, for as long as the board has power.
  digitalWrite(LIGHT, HIGH);   ~ Turns the pin on. HIGH means on. The semicolon ends the instruction, like a full stop.
  delay(1000);                 ~ Waits 1000 milliseconds, which is one second.
  digitalWrite(LIGHT, LOW);    ~ Turns the pin off. LOW means off.
  delay(1000);                 ~ Waits another second. Without this wait, the light would come back on too fast to see.
}                              ~ The end of loop(). The board jumps back to the top of loop().
`,
    acts: [], ms: 5000,
    goals: [goal('The light on pin 13 blinks on and off', (r) => switches(r, 13) >= 3)],
    tryThis: ['Change both waits to 200. What happens?', 'Make the "on" wait short and the "off" wait long, like a smoke alarm.'],
  },
  {
    id: 'learn-variable', set: 'learn', title: '2. Remember a number', board: 'uno', lang: 'cpp',
    intro: 'A variable is a box with a name that holds a number. Here it makes the blink slower each time.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'green' })],
    code: `
const int LIGHT = 13;          ~ The light's pin. This one never changes, so it is const.
int wait = 100;                ~ A box called "wait" with 100 in it. There is no const, so the program may change it.

void setup() {                 ~ Runs once at the start.
  pinMode(LIGHT, OUTPUT);      ~ This pin sends power out.
}

void loop() {                  ~ Runs for ever.
  digitalWrite(LIGHT, HIGH);   ~ Light on.
  delay(wait);                 ~ Waits for whatever number is in the box right now.
  digitalWrite(LIGHT, LOW);    ~ Light off.
  delay(wait);                 ~ Waits the same time again.
  wait = wait + 100;           ~ Takes the number out, adds 100, and puts it back. The next blink is slower.
  if (wait > 600) {            ~ "if" asks a question. Is the number bigger than 600? The lines in { } only run if the answer is yes.
    wait = 100;                ~ Starts again from a fast blink.
  }                            ~ The end of the "if".
}
`,
    acts: [], ms: 6000,
    goals: [goal('The blink gets slower', (r) => longestOn(r, 13) >= 400 && switches(r, 13, 0, 1000) >= 4)],
    tryThis: ['Add 50 instead of 100.', 'Make it speed up: start at 600 and take 100 away each time.'],
  },
  {
    id: 'learn-button', set: 'learn', title: '3. Use a button', board: 'uno', lang: 'cpp',
    intro: 'The board can listen as well as act. The light is on while you hold the button.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'blue' }), P('btn', 'button', 'Button', '2')],
    code: `
const int LIGHT = 13;               ~ The light's pin.
const int BUTTON = 2;               ~ The button's pin.

void setup() {
  pinMode(LIGHT, OUTPUT);           ~ The light's pin sends power out.
  pinMode(BUTTON, INPUT_PULLUP);    ~ The button's pin listens. PULLUP holds it at HIGH until the button joins it to GND.
}

void loop() {
  int pressed = digitalRead(BUTTON);  ~ Reads the pin and puts the answer, HIGH or LOW, in a box called "pressed".
  if (pressed == LOW) {             ~ Two equals signs compare. It reads backwards at first: LOW means the button IS pressed, because it joins the pin to GND.
    digitalWrite(LIGHT, HIGH);      ~ Pressed, so turn the light on.
  } else {                          ~ "else" means "if not".
    digitalWrite(LIGHT, LOW);       ~ Not pressed, so turn it off.
  }
}
`,
    acts: [{ ms: 1000, set: { btn: 1 } }, { ms: 2000, set: { btn: 0 } }], ms: 3000,
    goals: [
      goal('The light is off when nobody presses the button', (r) => !pinAt(r, 900, 13).level && !pinAt(r, 2900, 13).level),
      goal('The light is on while the button is pressed', (r) => pinAt(r, 1900, 13).level === 1),
    ],
    tryThis: ['Swap HIGH and LOW so the light is on until you press.', 'Make the light blink fast while you hold the button.'],
  },
  {
    id: 'learn-serial', set: 'learn', title: '4. Send messages and draw a graph', board: 'uno', lang: 'cpp',
    intro: 'Your board can talk to the computer. Print a name and a number, and Voltwren draws it live.',
    parts: [P('dial', 'dial', 'Dial', 'A0')],
    code: `
const int DIAL = A0;                ~ A0 to A5 can read values in between on and off. "A" is for analogue.

void setup() {
  Serial.begin(115200);             ~ Opens the line to the computer at 115,200 bits a second. The monitor must use the same speed.
}

void loop() {
  int value = analogRead(DIAL);     ~ Reads the dial: 0 is no voltage, 1023 is the full 5 volts.
  Serial.print("dial:");            ~ Sends the name, then a colon. Text goes in quote marks.
  Serial.println(value);            ~ Sends the number and ends the line. "dial:512" is all Voltwren needs to draw a graph.
  delay(50);                        ~ Waits a little, which gives 20 readings a second.
}
`,
    acts: [{ ms: 0, set: { dial: 0 } }, { ms: 1000, set: { dial: 100 } }], ms: 2000,
    goals: [goal('The program prints dial: with a number that follows the dial', (r) => { const v = readings(r, 'dial'); return v.length > 10 && v[0]! < 20 && v.at(-1)! > 1000; })],
    tryThis: ['Press Run, turn the dial, and watch the graph under the bench.', 'Print two readings on one line, such as "dial:512,half:256". You get two graphs, one above the other.'],
  },
  {
    id: 'learn-map', set: 'learn', title: '5. Fade a light with a dial', board: 'uno', lang: 'cpp',
    intro: 'Turn a dial and the light gets brighter. You learn how to change one range of numbers into another.',
    parts: [P('dial', 'dial', 'Dial', 'A0'), P('led', 'led', 'Light', '9', { colour: 'yellow' })],
    code: `
const int DIAL = A0;                          ~ The dial's pin.
const int LIGHT = 9;                          ~ Pin 9 has a ~ next to it on the board. Those pins can fade.

void setup() {
  pinMode(LIGHT, OUTPUT);                     ~ The light's pin sends power out.
}

void loop() {
  int turned = analogRead(DIAL);              ~ A number from 0 to 1023.
  int bright = map(turned, 0, 1023, 0, 255);  ~ analogWrite needs 0 to 255. map() stretches or squeezes one range to fit another.
  analogWrite(LIGHT, bright);                 ~ Switches the pin on and off 490 times a second. More time on looks brighter.
}
`.replace('has a ~ next', 'has a wavy line next'),
    acts: [{ ms: 0, set: { dial: 0 } }, { ms: 1000, set: { dial: 50 } }, { ms: 2000, set: { dial: 100 } }], ms: 3000,
    goals: [
      goal('The light is off with the dial at 0', (r) => pinAt(r, 900, 9).duty < 0.02),
      goal('The light is half bright with the dial in the middle', (r) => near(pinAt(r, 1900, 9).duty, 0.5, 0.05)),
      goal('The light is fully bright with the dial at the end', (r) => pinAt(r, 2900, 9).duty > 0.97),
    ],
    tryThis: ['Swap 0 and 255 in map() so the dial works backwards.'],
  },
  {
    id: 'learn-for', set: 'learn', title: '6. Count with a loop', board: 'uno', lang: 'cpp',
    intro: 'A "for" loop repeats something a set number of times. This one makes a light breathe.',
    parts: [P('led', 'led', 'Light', '9', { colour: 'white' })],
    code: `
const int LIGHT = 9;                                      ~ A pin that can fade.

void setup() {
  pinMode(LIGHT, OUTPUT);                                 ~ The light's pin sends power out.
}

void loop() {
  for (int bright = 0; bright <= 255; bright = bright + 5) {  ~ Three parts: start at 0; keep going while it is 255 or less; add 5 each time.
    analogWrite(LIGHT, bright);                           ~ Sets the brightness to the count.
    delay(20);                                            ~ Waits so you can see each step.
  }                                                       ~ Goes back for the next count.
  for (int bright = 255; bright >= 0; bright = bright - 5) {  ~ The same thing backwards: count down to 0.
    analogWrite(LIGHT, bright);                           ~ A little dimmer each time.
    delay(20);
  }
}
`,
    acts: [], ms: 5000,
    goals: [goal('The light fades up and down smoothly', (r) => { const d = duties(r, 9); const steps = new Set(d.map((x) => x.toFixed(2))); return steps.size > 30 && Math.max(...d) > 0.95 && Math.min(...d.slice(100)) < 0.05; })],
    tryThis: ['Change both waits to 5 for a fast flutter.', 'Count in steps of 1. Is it smoother?'],
  },
  {
    id: 'learn-sound', set: 'learn', title: '7. Play a tune', board: 'uno', lang: 'cpp',
    intro: 'Make your own instruction, called a function, and use it to play notes.',
    parts: [P('buz', 'buzzer', 'Buzzer', '8')],
    code: `
const int BUZZER = 8;                  ~ The buzzer's pin.

void playNote(int note, int length) {  ~ Makes a new instruction called playNote. It needs two numbers each time you use it.
  tone(BUZZER, note);                  ~ Moves the buzzer that many times a second. More times a second makes a higher note.
  delay(length);                       ~ Lets the note play.
  noTone(BUZZER);                      ~ Stops the sound.
  delay(50);                           ~ A short gap, so two notes the same don't run together.
}

void setup() {
  playNote(262, 300);                  ~ Uses your instruction. 262 is the note C.
  playNote(330, 300);                  ~ E.
  playNote(392, 300);                  ~ G.
  playNote(523, 600);                  ~ C again, higher, and twice as long.
}

void loop() {                          ~ Nothing here, so the tune plays once. The loop() must still exist.
}
`,
    acts: [], ms: 2500,
    goals: [
      goal('It plays C, E, G and high C in order', (r) => { const f = r.samples.map((s) => s.pins[8]?.freq ?? 0).filter((x) => x > 100); const i = [262, 330, 392, 523].map((n) => f.findIndex((x) => near(x, n, 5))); return i.every((x, k) => x >= 0 && (k === 0 || x > i[k - 1]!)); }),
      goal('It goes quiet at the end', (r) => !pinAt(r, 2450, 8).freq),
    ],
    tryThis: ['Move the four playNote lines into loop() and add delay(1000) after them.', 'Write a tune. D is 294, F is 349, A is 440, B is 494.'],
  },
  {
    id: 'learn-temperature', set: 'learn', title: '8. Measure the temperature', board: 'uno', lang: 'cpp',
    intro: 'Turn a sensor\'s voltage into degrees, and see the temperature on a live graph.',
    parts: [P('temp', 'temperature', 'Temperature sensor', 'A0')],
    code: `
const int SENSOR = A0;                          ~ The sensor's middle leg.

void setup() {
  Serial.begin(115200);                         ~ Opens the line to the computer.
}

void loop() {
  int raw = analogRead(SENSOR);                 ~ A number from 0 to 1023.
  float volts = raw * 5.0 / 1024;               ~ "float" holds a number with a decimal point. This turns the reading back into volts. Write 5.0, not 5, to keep the decimals.
  float degrees = (volts - 0.5) * 100;          ~ This sensor gives 0.5 V at 0 °C, and 0.01 V more for each degree. The formula comes from its data sheet.
  Serial.print("temperature:");                 ~ The name for the graph.
  Serial.println(degrees);                      ~ The number.
  delay(200);                                   ~ Five readings a second.
}
`,
    acts: [{ ms: 0, set: { temp: 20 } }, { ms: 1500, set: { temp: 35 } }], ms: 3000,
    goals: [goal('It prints the right temperature', (r) => { const t = readings(r, 'temperature'); return t.length > 8 && near(t[2]!, 20, 1) && near(t.at(-1)!, 35, 1); })],
    tryThis: ['Also print Fahrenheit: degrees * 9 / 5 + 32.', 'Hold the real sensor between two fingers and watch the graph climb.'],
  },
  {
    id: 'learn-distance', set: 'learn', title: '9. Measure distance with sound', board: 'uno', lang: 'cpp',
    intro: 'The sensor clicks and listens for the echo, the way a bat does. The time tells you how far away something is.',
    parts: [P('dist', 'distance', 'Distance sensor', { trig: '9', echo: '10' }, { power: '5' })],
    code: `
const int TRIG = 9;                               ~ We ask for a click on this pin.
const int ECHO = 10;                              ~ The answer comes back on this one.

void setup() {
  pinMode(TRIG, OUTPUT);                          ~ TRIG sends.
  pinMode(ECHO, INPUT);                           ~ ECHO listens.
  Serial.begin(115200);                           ~ Opens the line to the computer.
}

void loop() {
  digitalWrite(TRIG, HIGH);                       ~ Starts the request.
  delayMicroseconds(10);                          ~ The sensor needs at least 10 millionths of a second.
  digitalWrite(TRIG, LOW);                        ~ Ends the request. The sensor clicks now.
  long time = pulseIn(ECHO, HIGH, 40000);         ~ Times how long ECHO stays HIGH, in millionths of a second. It gives up after 40,000. "long" holds bigger whole numbers than "int".
  long cm = time / 58;                            ~ Sound takes about 58 millionths of a second to go 1 cm and back.
  Serial.print("cm:");                            ~ The name for the graph.
  Serial.println(cm);                             ~ The distance.
  delay(100);                                     ~ Lets the old echo die away before the next click.
}
`,
    acts: [{ ms: 0, set: { dist: 20 } }, { ms: 1500, set: { dist: 100 } }], ms: 3000,
    goals: [goal('It prints the right distance', (r) => { const v = readings(r, 'cm'); return v.length > 10 && near(v[2]!, 20, 1) && near(v.at(-1)!, 100, 2); })],
    tryThis: ['Print a warning when something is closer than 10 cm.'],
  },
  {
    id: 'learn-display', set: 'learn', title: '10. Write on a display', board: 'uno', lang: 'cpp', helper: 'display',
    intro: 'Show words and numbers on a small screen, so your project works without a computer.',
    parts: [P('lcd', 'display', 'Text display', { sda: 'A4', scl: 'A5' }, { power: '5' })],
    code: `
#include "TextDisplay.h"            ~ Brings in a helper file from this project. It knows how to talk to the display. Click its tab if you are curious.

TextDisplay screen;                 ~ Makes one display and calls it "screen".
int seconds = 0;                    ~ A box to count in.

void setup() {
  screen.begin();                   ~ Wakes the display.
  screen.print("Hello!");           ~ Writes from the top left corner.
}

void loop() {
  screen.at(0, 1);                  ~ Moves to column 0 on row 1. Counting starts at 0, so row 1 is the second line.
  screen.print("Seconds: ");        ~ Writes the words.
  screen.print(seconds);            ~ Writes the number that is in the box.
  delay(1000);                      ~ Waits one second.
  seconds = seconds + 1;            ~ Adds one.
}
`,
    acts: [], ms: 3500,
    goals: [
      goal('The top line says Hello!', (r) => r.samples.at(-1)!.display[0].startsWith('Hello!')),
      goal('The second line counts the seconds', (r) => /Seconds: [23]/.test(r.samples.at(-1)!.display[1])),
    ],
    tryThis: ['Put your name on the top line. It has room for 16 letters.', 'Join this with lesson 8 to make a thermometer.'],
  },
  {
    id: 'py-blink', set: 'learn', title: 'Python 1. Make a light blink', board: 'esp32', lang: 'python',
    intro: 'The first program again, this time in MicroPython on an ESP32. Python uses fewer symbols.',
    parts: [P('led', 'led', 'Light', '2', { colour: 'blue' })],
    code: `
from machine import Pin        ~ Brings in Pin, the tool that controls the board's pins.
from time import sleep         ~ Brings in sleep, which waits.

light = Pin(2, Pin.OUT)        ~ Sets pin 2 to send power out, and calls it "light".

while True:                    ~ Repeats for ever. The colon starts a block. Everything in the block has four spaces in front.
    light.on()                 ~ Turns the light on.
    sleep(1)                   ~ Waits one second.
    light.off()                ~ Turns the light off.
    sleep(1)                   ~ Waits again. Then Python goes back to "while True".
`,
    acts: [], ms: 5000,
    goals: [goal('The light on pin 2 blinks on and off', (r) => switches(r, 2) >= 3)],
    tryThis: ['Try sleep(0.2).', 'Take the four spaces off one line and press Run. Python tells you what is wrong.'],
  },
  {
    id: 'py-button', set: 'learn', title: 'Python 2. Use a button', board: 'esp32', lang: 'python',
    intro: 'The light is on while you hold the button.',
    parts: [P('led', 'led', 'Light', '2', { colour: 'green' }), P('btn', 'button', 'Button', '4')],
    code: `
from machine import Pin                    ~ Brings in Pin.
from time import sleep_ms                  ~ Brings in a wait that counts in milliseconds.

light = Pin(2, Pin.OUT)                    ~ The light's pin sends power out.
button = Pin(4, Pin.IN, Pin.PULL_UP)       ~ The button's pin listens. PULL_UP holds it at 1 until the button joins it to GND.

while True:
    if button.value() == 0:                ~ 0 means pressed, because pressing joins the pin to GND. Two equals signs compare.
        light.on()                         ~ Eight spaces: this line belongs to the "if".
    else:                                  ~ If it isn't pressed.
        light.off()
    sleep_ms(10)                           ~ A very short rest, so the board can do its other jobs.
`,
    acts: [{ ms: 1000, set: { btn: 1 } }, { ms: 2000, set: { btn: 0 } }], ms: 3000,
    goals: [
      goal('The light is off when nobody presses the button', (r) => !pinAt(r, 900, 2).level && !pinAt(r, 2900, 2).level),
      goal('The light is on while the button is pressed', (r) => pinAt(r, 1900, 2).level === 1),
    ],
    tryThis: ['Make the light blink while you hold the button.'],
  },
  {
    id: 'py-graph', set: 'learn', title: 'Python 3. Graph the temperature', board: 'esp32', lang: 'python',
    intro: 'Read a sensor and draw it live.',
    parts: [P('temp', 'temperature', 'Temperature sensor', '34')],
    code: `
from machine import ADC, Pin               ~ ADC reads voltages in between on and off.
from time import sleep_ms

sensor = ADC(Pin(34), atten=ADC.ATTN_11DB)  ~ Reads pin 34. ATTN_11DB sets the widest range, up to about 3.3 V.

while True:
    volts = sensor.read_uv() / 1000000     ~ read_uv() gives millionths of a volt. Dividing by a million gives volts.
    degrees = (volts - 0.5) * 100          ~ This sensor gives 0.5 V at 0 °C, and 0.01 V more for each degree.
    print("temperature:%.1f" % degrees)    ~ %.1f is a gap for a number with one decimal place. The name and colon make the graph work.
    sleep_ms(200)                          ~ Five readings a second.
`,
    acts: [{ ms: 0, set: { temp: 20 } }, { ms: 1500, set: { temp: 35 } }], ms: 3000,
    goals: [goal('It prints the right temperature', (r) => { const t = readings(r, 'temperature'); return t.length > 8 && near(t[2]!, 20, 1) && near(t.at(-1)!, 35, 1); })],
    tryThis: ['Print the highest temperature so far as a second reading.'],
  },
  {
    id: 'py-function', set: 'learn', title: 'Python 4. Fade with your own function', board: 'esp32', lang: 'python',
    intro: 'Make a new instruction with "def", and use it to make a light breathe.',
    parts: [P('led', 'led', 'Light', '5', { colour: 'orange' })],
    code: `
from machine import Pin, PWM                ~ PWM switches a pin on and off very fast. More time on looks brighter.
from time import sleep_ms

light = PWM(Pin(5), freq=1000, duty_u16=0)  ~ 1000 times a second, starting fully off.

def fade(start, end, step):                 ~ "def" makes a new instruction called fade. It needs three numbers.
    for bright in range(start, end, step):  ~ Counts from start to end, in steps.
        light.duty_u16(bright)              ~ 0 is off and 65535 is fully on.
        sleep_ms(20)                        ~ Waits so you can see each step.

while True:
    fade(0, 65535, 1000)                    ~ Counts up: brighter.
    fade(65535, 0, -1000)                   ~ A step below zero counts down: dimmer.
`,
    acts: [], ms: 5000,
    goals: [goal('The light fades up and down smoothly', (r) => { const d = duties(r, 5); return new Set(d.map((x) => x.toFixed(2))).size > 30 && Math.max(...d) > 0.95 && Math.min(...d.slice(100)) < 0.05; })],
    tryThis: ['Use steps of 300 for a slow breath.'],
  },
];

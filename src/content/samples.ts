import { angleAt, colourAt, dotsLit, goal, near, pinAt, readings, switches } from './goals';
import { P } from './learn';
import type { Lesson } from './types';

const loudness = (r: Parameters<typeof pinAt>[0], ms: number, n: number) => pinAt(r, ms, n).freq;

export const SAMPLES: Lesson[] = [
  {
    id: 'sample-theremin', set: 'sample', title: 'Light theremin', board: 'uno', lang: 'cpp',
    intro: 'An instrument you play without touching it. Wave your hand over a light sensor and the note slides up and down. It needs only a light sensor, a resistor and a buzzer.',
    parts: [P('light', 'light', 'Light sensor', 'A0'), P('buz', 'buzzer', 'Buzzer', '8')],
    code: `
const int SENSOR = A0;                              ~ The light sensor's pin.
const int BUZZER = 8;                               ~ The buzzer's pin.

void setup() {
  Serial.begin(115200);                             ~ Opens the line to the computer, for the graph.
}

void loop() {
  int light = analogRead(SENSOR);                   ~ Bright light gives a high number. Your hand's shadow gives a low one.
  int note = map(light, 0, 1023, 150, 1500);        ~ Turns the light level into a note between 150 (low) and 1500 (high).
  if (light < 50) {                                 ~ Is the sensor fully covered?
    noTone(BUZZER);                                 ~ Then be quiet. This is how you stop between notes.
  } else {
    tone(BUZZER, note);                             ~ Otherwise play the note.
  }
  Serial.print("light:");                           ~ Sends both numbers on one line, with a comma between.
  Serial.print(light);
  Serial.print(",note:");
  Serial.println(note);                             ~ Ends the line. The graph under the bench shows your playing.
  delay(20);                                        ~ 50 new notes a second sounds like one smooth slide.
}
`,
    acts: [{ ms: 0, set: { light: 20 } }, { ms: 1000, set: { light: 80 } }, { ms: 2000, set: { light: 0 } }], ms: 3000,
    goals: [
      goal('Dim light plays a low note', (r) => near(loudness(r, 900, 8), 420, 40)),
      goal('Bright light plays a high note', (r) => near(loudness(r, 1900, 8), 1230, 60)),
      goal('Covering the sensor stops the sound', (r) => !loudness(r, 2900, 8)),
    ],
    tryThis: ['Swap 150 and 1500, so shadows play high notes.', 'Round the note to the nearest 50 for a robot sound: note = note / 50 * 50;'],
  },
  {
    id: 'sample-theremin-py', set: 'sample', title: 'Light theremin in Python', board: 'esp32', lang: 'python',
    intro: 'The same instrument for an ESP32, in MicroPython.',
    parts: [P('light', 'light', 'Light sensor', '34'), P('buz', 'buzzer', 'Buzzer', '18')],
    code: `
from machine import ADC, PWM, Pin                     ~ The tools for reading a voltage, making a note, and choosing a pin.
from time import sleep_ms

sensor = ADC(Pin(34), atten=ADC.ATTN_11DB)            ~ The light sensor, with the widest range.
buzzer = PWM(Pin(18), freq=440, duty_u16=0)           ~ The buzzer. A duty of 0 keeps it quiet for now.

while True:
    light = sensor.read()                             ~ 0 in the dark, up to 4095 in bright light.
    note = 150 + light * 1350 // 4095                 ~ Changes 0-4095 into 150-1500. // divides and drops the fraction.
    if light < 200:                                   ~ Is the sensor covered?
        buzzer.duty_u16(0)                            ~ Quiet.
    else:
        buzzer.freq(note)                             ~ Sets the note.
        buzzer.duty_u16(32768)                        ~ On half the time, which is the loudest.
    print("light:%d,note:%d" % (light, note))         ~ Two readings for the graph.
    sleep_ms(20)
`,
    acts: [{ ms: 0, set: { light: 20 } }, { ms: 1000, set: { light: 80 } }, { ms: 2000, set: { light: 0 } }], ms: 3000,
    goals: [
      goal('Dim light plays a low note', (r) => near(loudness(r, 900, 18), 420, 40)),
      goal('Bright light plays a high note', (r) => near(loudness(r, 1900, 18), 1230, 60)),
      goal('Covering the sensor stops the sound', (r) => !loudness(r, 2900, 18)),
    ],
  },
  {
    id: 'sample-reaction', set: 'sample', title: 'Reaction timer game', board: 'uno', lang: 'cpp',
    intro: 'Wait for the light, then hit the button as fast as you can. It tells you your time.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'green' }), P('btn', 'button', 'Button', '2')],
    code: `
const int LIGHT = 13;                               ~ The light's pin.
const int BUTTON = 2;                               ~ The button's pin.

void setup() {
  pinMode(LIGHT, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);                    ~ Reads LOW while pressed.
  Serial.begin(115200);
  randomSeed(analogRead(A5));                       ~ An unused pin gives a slightly random reading. This makes each game different.
}

void loop() {
  Serial.println("Get ready...");
  delay(random(1000, 3000));                        ~ Waits between 1 and 3 seconds. You can't guess it.
  digitalWrite(LIGHT, HIGH);                        ~ Go!
  unsigned long start = millis();                   ~ millis() is a stopwatch: milliseconds since the board started. "unsigned long" is a very big box with no minus numbers.
  while (digitalRead(BUTTON) == HIGH) {             ~ "while" repeats for as long as the button is NOT pressed. There is nothing inside, so it just waits.
  }
  unsigned long took = millis() - start;            ~ Time now, minus time at the start.
  digitalWrite(LIGHT, LOW);
  Serial.print("reaction:");                        ~ Goes on the graph too, so you can see yourself get faster.
  Serial.println(took);
  delay(1000);                                      ~ A rest before the next round.
}
`,
    acts: [{ ms: 4000, set: { btn: 1 } }, { ms: 4500, set: { btn: 0 } }], ms: 5000,
    goals: [
      goal('The light comes on after a wait', (r) => !pinAt(r, 500, 13).level && pinAt(r, 3900, 13).level === 1),
      goal('Pressing the button prints your time', (r) => readings(r, 'reaction').length === 1 && readings(r, 'reaction')[0]! > 500),
    ],
    tryThis: ['Catch cheats: if the button is already pressed when the light comes on, print "Too soon!".'],
  },
  {
    id: 'sample-parking', set: 'sample', title: 'Parking sensor', board: 'uno', lang: 'cpp',
    intro: 'Beeps faster as something gets closer, like a car reversing.',
    parts: [P('dist', 'distance', 'Distance sensor', { trig: '9', echo: '10' }, { power: '5' }), P('buz', 'buzzer', 'Buzzer', '8'), P('led', 'led', 'Light', '13', { colour: 'red' })],
    code: `
const int TRIG = 9;
const int ECHO = 10;
const int BUZZER = 8;
const int LIGHT = 13;

long measure() {                                ~ Your own instruction that gives a number back. "long" says what kind of number.
  digitalWrite(TRIG, HIGH);                     ~ Asks for a click.
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long time = pulseIn(ECHO, HIGH, 30000);       ~ Times the echo. Gives 0 if nothing comes back in time.
  if (time == 0) {                              ~ No echo means nothing is near.
    return 400;                                 ~ "return" hands the answer back and leaves. 400 cm means "far away".
  }
  return time / 58;                             ~ Changes the time into centimetres.
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(LIGHT, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  long cm = measure();                          ~ Uses your instruction and keeps the answer.
  Serial.print("cm:");
  Serial.println(cm);
  if (cm < 100) {                               ~ Only beep when something is within 1 metre.
    digitalWrite(LIGHT, HIGH);
    tone(BUZZER, 1000, 50);                     ~ A third number makes the note stop by itself, after 50 ms.
    delay(50);
    digitalWrite(LIGHT, LOW);
    delay(cm * 5);                              ~ Closer means a smaller number, so a shorter wait and faster beeps.
  } else {
    delay(100);
  }
}
`,
    acts: [{ ms: 0, set: { dist: 200 } }, { ms: 1000, set: { dist: 80 } }, { ms: 3000, set: { dist: 10 } }], ms: 5000,
    goals: [
      goal('It is quiet when nothing is near', (r) => switches(r, 13, 0, 1000) === 0),
      goal('It beeps faster as something gets closer', (r) => switches(r, 13, 3100, 5000) > switches(r, 13, 1000, 2900) * 2 && switches(r, 13, 1000, 2900) > 2),
    ],
  },
  {
    id: 'sample-thermometer', set: 'sample', title: 'Room thermometer', board: 'uno', lang: 'cpp', helper: 'display',
    intro: 'Shows the temperature, and the highest it has been, on a small screen.',
    parts: [P('temp', 'temperature', 'Temperature sensor', 'A0'), P('lcd', 'display', 'Text display', { sda: 'A4', scl: 'A5' }, { power: '5' })],
    code: `
#include "TextDisplay.h"                      ~ The helper file for the display.

TextDisplay screen;                           ~ One display, called "screen".
float highest = -100;                         ~ Starts very low, so the first reading always beats it.

void setup() {
  screen.begin();                             ~ Wakes the display.
  Serial.begin(115200);
}

void loop() {
  float volts = analogRead(A0) * 5.0 / 1024;  ~ Turns the reading into volts.
  float degrees = (volts - 0.5) * 100;        ~ And the volts into degrees.
  if (degrees > highest) {                    ~ A new record?
    highest = degrees;                        ~ Remember it.
  }
  screen.at(0, 0);                            ~ Top line.
  screen.print("Now  ");
  screen.print(degrees, 1);                   ~ The 1 asks for one decimal place.
  screen.print(" C  ");                       ~ The spaces rub out anything left over from a longer number.
  screen.at(0, 1);                            ~ Second line.
  screen.print("High ");
  screen.print(highest, 1);
  screen.print(" C  ");
  Serial.print("temperature:");
  Serial.println(degrees);
  delay(500);
}
`,
    acts: [{ ms: 0, set: { temp: 20 } }, { ms: 1500, set: { temp: 30 } }, { ms: 3000, set: { temp: 22 } }], ms: 4500,
    goals: [
      goal('The screen shows the temperature now', (r) => /Now\s+2[12]\.\d C/.test(r.samples.at(-1)!.display[0])),
      goal('The screen remembers the highest', (r) => /High\s+(29|30)\.\d C/.test(r.samples.at(-1)!.display[1])),
    ],
  },
  {
    id: 'sample-pointer', set: 'sample', title: 'Point with a servo', board: 'uno', lang: 'cpp', libs: ['arduino-libraries/Servo@1.2.2'],
    intro: 'A servo copies the angle of a dial. The start of a robot arm, a barrier or a pet feeder.',
    parts: [P('dial', 'dial', 'Dial', 'A0'), P('srv', 'servo', 'Servo', '9')],
    code: `
#include <Servo.h>                               ~ Brings in the Servo library. Voltwren downloads it the first time you build.

Servo arm;                                       ~ Makes one servo and calls it "arm".

void setup() {
  arm.attach(9);                                 ~ The servo's orange wire is on pin 9.
}

void loop() {
  int turned = analogRead(A0);                   ~ The dial, 0 to 1023.
  int angle = map(turned, 0, 1023, 0, 180);      ~ A servo turns from 0 to 180 degrees.
  arm.write(angle);                              ~ Tells the servo where to go. It moves there and holds.
  delay(15);                                     ~ Gives it time to move.
}
`,
    acts: [{ ms: 0, set: { dial: 0 } }, { ms: 1000, set: { dial: 50 } }, { ms: 2000, set: { dial: 100 } }], ms: 3000,
    goals: [goal('The servo follows the dial', (r) => near(angleAt(r, 900, 9), 0, 4) && near(angleAt(r, 1900, 9), 90, 4) && near(angleAt(r, 2900, 9), 180, 4))],
  },
  {
    id: 'sample-nightlight', set: 'sample', title: 'Night light in Python', board: 'esp32', lang: 'python',
    intro: 'Comes on by itself as the room gets dark, and gets brighter the darker it is.',
    parts: [P('light', 'light', 'Light sensor', '34'), P('led', 'led', 'Light', '5', { colour: 'yellow' })],
    code: `
from machine import ADC, PWM, Pin
from time import sleep_ms

DARK = 1500                                        ~ Below this, the room counts as dark. Capital letters remind you not to change it in the program.

sensor = ADC(Pin(34), atten=ADC.ATTN_11DB)
lamp = PWM(Pin(5), freq=1000, duty_u16=0)

while True:
    light = sensor.read()                          ~ How bright is the room? 0 to 4095.
    if light < DARK:
        bright = (DARK - light) * 65535 // DARK    ~ The darker the room, the bigger this number.
    else:
        bright = 0                                 ~ Bright room: lamp off.
    lamp.duty_u16(bright)                          ~ Sets the lamp.
    print("room:%d,lamp:%d" % (light, bright // 16))  ~ Both on the graph. Dividing by 16 keeps the two lines a similar size.
    sleep_ms(50)
`,
    acts: [{ ms: 0, set: { light: 90 } }, { ms: 1000, set: { light: 20 } }, { ms: 2000, set: { light: 0 } }], ms: 3000,
    goals: [
      goal('The lamp is off in a bright room', (r) => pinAt(r, 900, 5).duty === 0),
      goal('It gets brighter as the room gets darker', (r) => pinAt(r, 1900, 5).duty > 0.3 && pinAt(r, 2900, 5).duty > 0.95),
    ],
  },
  {
    id: 'sample-rainbow', set: 'sample', title: 'Rainbow light strip', board: 'uno', lang: 'cpp', libs: ['adafruit/Adafruit NeoPixel@1.15.6'],
    intro: 'A rainbow that slides along a strip of colour lights. The dial sets how bright it is. The same code works for a ring or a panel.',
    parts: [P('strip', 'strip', 'Light strip', '6', { lights: '8' }), P('dial', 'dial', 'Dial', 'A0')],
    code: `
#include <Adafruit_NeoPixel.h>                        ~ Brings in the library for colour strips.

const int STRIP = 6;                                  ~ The strip's DIN wire is on pin 6.
const int LIGHTS = 8;                                 ~ How many lights are on your strip.

Adafruit_NeoPixel strip(LIGHTS, STRIP);               ~ Makes one strip, with that many lights, on that pin.
long start = 0;                                       ~ Where the rainbow begins. It grows, so the rainbow slides.

void setup() {
  strip.begin();                                      ~ Gets the pin ready.
}

void loop() {
  int dial = analogRead(A0);                          ~ The dial, 0 to 1023.
  strip.setBrightness(map(dial, 0, 1023, 0, 100));    ~ 255 is full brightness. 100 is plenty, and it saves power.
  strip.rainbow(start);                               ~ Works out a rainbow colour for every light.
  strip.show();                                       ~ Sends the colours. Nothing changes on the strip until you do this.
  start = start + 512;                                ~ Moves the rainbow along a little. 65536 is once round all the colours.
  delay(20);
}
`,
    acts: [{ ms: 0, set: { dial: 100 } }, { ms: 1500, set: { dial: 0 } }], ms: 2000,
    goals: [
      goal('The lights are different colours', (r) => colourAt(r, 1000, 6, 0).join() !== colourAt(r, 1000, 6, 4).join() && [0, 4].every((n) => colourAt(r, 1000, 6, n).some((c) => c > 20))),
      goal('The rainbow moves', (r) => colourAt(r, 500, 6, 0).join() !== colourAt(r, 1000, 6, 0).join()),
      goal('Turning the dial right down makes it dark', (r) => colourAt(r, 1900, 6, 0).every((c) => c < 3)),
    ],
    tryThis: ['Make the whole strip red: strip.fill(strip.Color(255, 0, 0)); in place of strip.rainbow(start);', 'Change 512 to 2048 for a faster rainbow.'],
  },
  {
    id: 'sample-oled', set: 'sample', title: 'Light meter on a small screen', board: 'uno', lang: 'cpp', libs: ['adafruit/Adafruit SSD1306@2.5.18'],
    intro: 'Shows how bright the room is, with a number and a bar, on a sharp little OLED screen.',
    parts: [P('oled', 'oled', 'OLED screen', { sda: 'A4', scl: 'A5' }, { power: '5' }), P('light', 'light', 'Light sensor', 'A0')],
    code: `
#include <Adafruit_SSD1306.h>                         ~ Brings in the library for this kind of screen.

Adafruit_SSD1306 screen(128, 64);                     ~ One screen, 128 dots across and 64 down.

void setup() {
  screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);           ~ Wakes the screen. 0x3C is its address. A few screens use 0x3D.
  screen.setTextColor(SSD1306_WHITE);                 ~ Lit dots on a dark background.
}

void loop() {
  int light = analogRead(A0);                         ~ 0 in the dark, 1023 in bright light.
  int percent = map(light, 0, 1023, 0, 100);          ~ Turns that into 0 to 100.
  screen.clearDisplay();                              ~ Rubs out the old picture.
  screen.setTextSize(1);                              ~ Small letters.
  screen.setCursor(0, 0);                             ~ Starts at the top left: 0 across, 0 down.
  screen.print("Room light");
  screen.setTextSize(3);                              ~ Three times bigger.
  screen.setCursor(0, 16);
  screen.print(percent);
  screen.print("%");
  screen.drawRect(0, 50, 128, 14, SSD1306_WHITE);     ~ An empty box: across, down, width, height.
  screen.fillRect(0, 50, percent * 128L / 100, 14, SSD1306_WHITE);  ~ A filled box that grows with the light. The L lets the sum go past 32767.
  screen.display();                                   ~ Sends the picture. Nothing shows until you do this.
  delay(100);
}
`,
    acts: [{ ms: 0, set: { light: 20 } }, { ms: 1500, set: { light: 90 } }], ms: 3000,
    goals: [
      goal('The screen shows some writing', (r) => dotsLit(r, 1400, [0, 60], [0, 8]) > 50),
      goal('The bar is short in dim light', (r) => near(dotsLit(r, 1400, [2, 126], [56, 57]), 23, 4)),
      goal('The bar is long in bright light', (r) => near(dotsLit(r, 2900, [2, 126], [56, 57]), 112, 4)),
    ],
    tryThis: ['Draw a circle: screen.drawCircle(110, 24, 12, SSD1306_WHITE);'],
  },
  {
    id: 'sample-level', set: 'sample', title: 'Spirit level with lights', board: 'uno', lang: 'cpp', libs: ['adafruit/Adafruit NeoPixel@1.15.6', 'adafruit/Adafruit MPU6050@2.2.9'],
    intro: 'Tilt the motion sensor and a light slides along the strip, like the bubble in a spirit level. It turns green when it is level.',
    parts: [P('motion', 'motion', 'Motion sensor', { sda: 'A4', scl: 'A5' }, { power: '5' }), P('strip', 'strip', 'Light strip', '6', { lights: '9' })],
    code: `
#include <Adafruit_MPU6050.h>                         ~ Brings in the library for the motion sensor.
#include <Adafruit_NeoPixel.h>                        ~ And the one for the strip.

Adafruit_MPU6050 sensor;                              ~ One motion sensor.
Adafruit_NeoPixel strip(9, 6);                        ~ 9 lights, on pin 6. An odd number has a middle.

void setup() {
  Serial.begin(115200);
  strip.begin();
  if (!sensor.begin()) {                              ~ The ! means "not". Did the sensor fail to answer?
    Serial.println("No sensor. Check its wires.");
    while (true) {                                    ~ Then stop here for good.
      delay(100);
    }
  }
}

void loop() {
  sensors_event_t push, turn, heat;                   ~ Three boxes for the readings: pushes, turning and temperature.
  sensor.getEvent(&push, &turn, &heat);               ~ Fills all three. The & lets the library write into your boxes.
  float side = push.acceleration.y;                   ~ How much of gravity's pull points sideways. 0 is level. 9.8 is on its side.
  Serial.print("side:");
  Serial.println(side);
  int spot = 4 + round(side);                         ~ The middle light is number 4. Tilting moves the spot.
  spot = constrain(spot, 0, 8);                       ~ Stops it falling off either end.
  strip.clear();                                      ~ All lights off...
  if (spot == 4) {
    strip.setPixelColor(spot, 0, 60, 0);              ~ ...then one on: red, green, blue. This is green.
  } else {
    strip.setPixelColor(spot, 60, 20, 0);             ~ And this is orange.
  }
  strip.show();
  delay(20);
}
`,
    acts: [{ ms: 0, set: { motion: 0, 'motion/side': 0 } }, { ms: 1000, set: { 'motion/side': 12 } }, { ms: 2000, set: { 'motion/side': -50 } }], ms: 3000,
    goals: [
      goal('The middle light is green when it is level', (r) => colourAt(r, 900, 6, 4).join() === '0,60,0'),
      goal('Tilting right moves the light', (r) => colourAt(r, 1900, 6, 6).join() === '60,20,0' && !colourAt(r, 1900, 6, 4).some(Boolean)),
      goal('Tilting a long way left stops at the end', (r) => colourAt(r, 2900, 6, 0).join() === '60,20,0'),
    ],
  },
  {
    id: 'sample-chaser-py', set: 'sample', title: 'Chasing lights in Python', board: 'esp32', lang: 'python',
    intro: 'One light runs up and down a colour strip and leaves a tail, in MicroPython.',
    parts: [P('strip', 'strip', 'Light strip', '5', { lights: '8' })],
    code: `
from machine import Pin
from neopixel import NeoPixel                         ~ The tool for colour strips. It is built in to MicroPython.
from time import sleep_ms

LIGHTS = 8
strip = NeoPixel(Pin(5), LIGHTS)                      ~ The strip's DIN wire is on pin 5.
spot = 0                                              ~ Which light is lit. The first one is number 0.
step = 1                                              ~ Which way it moves: 1 is forwards, -1 is back.

while True:
    for n in range(LIGHTS):                           ~ For every light...
        red, green, blue = strip[n]                   ~ ...read its colour...
        strip[n] = (red // 3, green // 3, blue // 3)  ~ ...and dim it to a third. This makes the tail.
    strip[spot] = (0, 80, 120)                        ~ Lights the new spot in blue-green.
    strip.write()                                     ~ Sends the colours to the strip.
    spot = spot + step
    if spot == 0 or spot == LIGHTS - 1:               ~ At either end...
        step = -step                                  ~ ...turn round.
    sleep_ms(80)
`,
    acts: [], ms: 1500,
    goals: [
      goal('The light starts at one end', (r) => colourAt(r, 50, 5, 0).join() === '0,80,120'),
      goal('It leaves a tail', (r) => colourAt(r, 280, 5, 2).join() === '0,26,40' && colourAt(r, 280, 5, 3).join() === '0,80,120'),
      goal('It turns round at the far end', (r) => r.samples.some((s) => s.ms > 700 && s.strips[5]?.[6 * 3 + 2] === 120)),
    ],
  },
];

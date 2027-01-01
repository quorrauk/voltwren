// "Code from my parts": one part in, a wired project with working code out.
import { BOARDS } from '../model/boards';
import { goodOhms, LED_VOLTS } from '../model/sums';
import type { Board, Meta, Part, Project } from '../model/types';
import { DISPLAY_H } from './helpers';

/** Pins that are safe to use on each board, best first. */
export const PINS: Record<Board, { on: string[]; fade: string[]; read: string[] }> = {
  uno: { on: ['7', '4', '2', '8'], fade: ['9', '6', '5'], read: ['A0', 'A1'] },
  unor4: { on: ['7', '4', '2', '8'], fade: ['9', '6', '5'], read: ['A0', 'A1'] },
  esp32: { on: ['18', '19', '23', '27'], fade: ['25', '26', '32'], read: ['34', '35'] },
  xiao: { on: ['D0', 'D8', 'D9', 'D10'], fade: ['D3', 'D8', 'D9'], read: ['D1', 'D2'] },
  c3: { on: ['4', '5', '6', '7'], fade: ['5', '6', '7'], read: ['0', '1'] },
};
interface Made { parts: Part[]; code: string; libs?: string[]; helper?: boolean }
export interface Starter {
  id: string;
  name: string;
  /** What the starter code does. */
  does: string;
  /** Finds the part in a Sparkbench list, by its name. */
  is: RegExp;
  not?: RegExp;
  make: (b: Board, called: string) => Made;
}

export const part = (kind: string, name: string, pins: Record<string, string>, options?: Record<string, string>): Part => ({ id: `${kind}-${Object.values(pins)[0]}`, kind, name, pins, ...(options ? { options } : {}) });
export const led = (b: Board, colour: string, name: string, pin: string): Part => {
  const p = part('led', name, { signal: pin }, { colour });
  p.options!.ohms = String(Math.max(220, goodOhms(p, b)));
  return p;
};
export const volts = (b: Board) => (BOARDS[b].volts === 5 ? '5' : '3.3');
export const most = (b: Board) => BOARDS[b].adcMax;
const i2c = (b: Board) => ({ sda: BOARDS[b].i2c.sda, scl: BOARDS[b].i2c.scl });
export const lines = (...l: string[]) => l.join('\n') + '\n';
const colourIn = (name: string) => (/\b(probably )?(red|orange|yellow|green|blue|white)\b/i.exec(name)?.[2] ?? 'red').toLowerCase();

/** A sensor that says yes or no on one wire. */
const yesNo = (label: string, yes: string, no: string, low: boolean, gives?: string) => (b: Board): Made => {
  const pin = PINS[b].on[0]!;
  return {
    parts: [part('other', label, { signal: pin }, { power: gives ? '5' : volts(b), ...(gives ? { gives } : {}) })],
    code: lines(
      `const int SENSOR = ${pin};  // the sensor's signal wire`, '',
      'void setup() {', '  pinMode(SENSOR, INPUT);', '  Serial.begin(115200);', '}', '',
      'void loop() {', `  bool found = digitalRead(SENSOR) == ${low ? 'LOW' : 'HIGH'};  // this kind of sensor gives ${low ? 'LOW' : 'HIGH'} for yes`,
      '  if (found) {', `    Serial.println("${yes}");`, '  } else {', `    Serial.println("${no}");`, '  }', '  delay(200);', '}'),
  };
};

export const STARTERS: Starter[] = [
  {
    id: 'rgb', name: 'RGB LED (4 legs)', does: 'Mixes red, green and blue into different colours.', is: /\bRGB LED\b/i, not: /module|strip|matrix|panel/i,
    make: (b) => {
      const [r, g, u] = PINS[b].fade as [string, string, string];
      return {
        parts: [led(b, 'red', 'Red leg', r), led(b, 'green', 'Green leg', g), led(b, 'blue', 'Blue leg', u)],
        code: lines(
          '// For an RGB LED whose longest leg goes to GND (common cathode).', `const int RED = ${r};`, `const int GREEN = ${g};`, `const int BLUE = ${u};`, '',
          '// Your own instruction: sets how bright each colour is, from 0 (off) to 255 (full).', 'void colour(int red, int green, int blue) {', '  analogWrite(RED, red);', '  analogWrite(GREEN, green);', '  analogWrite(BLUE, blue);', '}', '',
          'void setup() {', '  pinMode(RED, OUTPUT);', '  pinMode(GREEN, OUTPUT);', '  pinMode(BLUE, OUTPUT);', '}', '',
          'void loop() {', '  colour(255, 0, 0);    // red', '  delay(700);', '  colour(255, 80, 0);   // orange', '  delay(700);', '  colour(0, 255, 0);    // green', '  delay(700);', '  colour(0, 80, 255);   // sky blue', '  delay(700);', '  colour(120, 0, 255);  // purple', '  delay(700);', '}'),
      };
    },
  },
  {
    id: 'strip', name: 'Colour LED strip (WS2812, NeoPixel)', does: 'Sends one coloured light along the strip.', is: /WS2812|NeoPixel|RGB LED module|LED matrix panel/i,
    make: (b, called) => {
      const pin = PINS[b].on[0]!, size = /(\d+) ?[×x] ?(\d+)/.exec(called), few = /\b(\d+) RGB\b/.exec(called);
      const lights = size ? Math.min(256, Number(size[1]) * Number(size[2])) : few ? Number(few[1]) : 8;
      return {
        parts: [part('strip', 'Light strip', { signal: pin }, { lights: String(lights) })], libs: ['adafruit/Adafruit NeoPixel@1.15.6'],
        code: lines(
          '#include <Adafruit_NeoPixel.h>', '', `const int STRIP = ${pin};    // the strip's DIN wire`, `const int LIGHTS = ${lights};  // how many lights yours has`, '',
          'Adafruit_NeoPixel strip(LIGHTS, STRIP);', 'int spot = 0;  // which light is lit. The first one is number 0.', '',
          'void setup() {', '  strip.begin();', '  strip.setBrightness(40);  // 255 is full. Low is plenty, and saves power.', '}', '',
          'void loop() {', '  strip.clear();', '  strip.setPixelColor(spot, 0, 120, 255);  // red, green, blue', '  strip.show();  // nothing changes until you do this', '  spot = spot + 1;', '  if (spot == LIGHTS) {', '    spot = 0;', '  }', '  delay(80);', '}'),
      };
    },
  },
  {
    id: 'led', name: 'LED', does: 'Fades the light up and down.', is: /\bLED\b/i, not: /strip|matrix|bar|panel|module|display|segment|snap|RGB|driver/i,
    make: (b, called) => {
      const pin = PINS[b].fade[0]!, colour = colourIn(called) in LED_VOLTS ? colourIn(called) : 'red';
      return {
        parts: [led(b, colour, `${colour[0]!.toUpperCase()}${colour.slice(1)} LED`, pin)],
        code: lines(`const int LIGHT = ${pin};  // the LED's long leg, through its resistor`, '', 'void setup() {', '  pinMode(LIGHT, OUTPUT);', '}', '',
          'void loop() {', '  for (int bright = 0; bright <= 255; bright += 5) {  // 0 is off, 255 is full', '    analogWrite(LIGHT, bright);', '    delay(20);', '  }', '  for (int bright = 255; bright >= 0; bright -= 5) {', '    analogWrite(LIGHT, bright);', '    delay(20);', '  }', '}'),
      };
    },
  },
  {
    id: 'button', name: 'Push button or switch', does: 'Counts each press.', is: /push button|slide switch|tactile/i, not: /snap/i,
    make: (b) => {
      const pin = PINS[b].on[0]!;
      return {
        parts: [part('button', 'Button', { signal: pin })],
        code: lines(`const int BUTTON = ${pin};  // one side of the button. The other side goes to GND.`, 'int presses = 0;', 'bool wasDown = false;', '',
          'void setup() {', '  pinMode(BUTTON, INPUT_PULLUP);  // reads HIGH until you press it', '  Serial.begin(115200);', '}', '',
          'void loop() {', '  bool down = digitalRead(BUTTON) == LOW;', '  if (down && !wasDown) {  // only the moment it goes down', '    presses = presses + 1;', '    Serial.print("presses:");', '    Serial.println(presses);', '  }', '  wasDown = down;', '  delay(20);  // buttons bounce a little, so wait before looking again', '}'),
      };
    },
  },
  {
    id: 'joystick', name: 'Joystick', does: 'Prints which way you push it, for the graph.', is: /joystick/i,
    make: (b) => {
      const [x, y] = PINS[b].read as [string, string], press = PINS[b].on[0]!, half = Math.round(most(b) / 2);
      return {
        parts: [part('dial', 'Joystick, side to side (VRx)', { signal: x }), part('dial', 'Joystick, up and down (VRy)', { signal: y }), part('button', 'Joystick, press (SW)', { signal: press })],
        code: lines(`// Join the joystick's own + pin to ${volts(b) === '5' ? '5V' : '3V3'}, even if it says +5V.`, `const int SIDE = ${x};    // VRx`, `const int UP = ${y};      // VRy`, `const int PRESS = ${press};  // SW`, '',
          'void setup() {', '  pinMode(PRESS, INPUT_PULLUP);', '  Serial.begin(115200);', '}', '',
          'void loop() {', `  int side = analogRead(SIDE) - ${half};  // 0 in the middle, minus one way, plus the other`, `  int up = analogRead(UP) - ${half};`, '  bool pressed = digitalRead(PRESS) == LOW;', '  Serial.print("side:");', '  Serial.print(side);', '  Serial.print(",up:");', '  Serial.print(up);', '  Serial.print(",pressed:");', '  Serial.println(pressed);', '  delay(50);', '}'),
      };
    },
  },
  {
    id: 'dial', name: 'Dial (potentiometer)', does: 'Shows how far you turn it, as a percentage.', is: /potentiometer/i,
    make: (b) => {
      const pin = PINS[b].read[0]!;
      return {
        parts: [part('dial', 'Dial', { signal: pin })],
        code: lines(`const int DIAL = ${pin};  // the middle leg`, '', 'void setup() {', '  Serial.begin(115200);', '}', '',
          'void loop() {', `  int reading = analogRead(DIAL);                  // 0 to ${most(b)}`, `  int percent = map(reading, 0, ${most(b)}, 0, 100);`, '  Serial.print("turned:");', '  Serial.println(percent);', '  delay(50);', '}'),
      };
    },
  },
  {
    id: 'light', name: 'Light sensor (LDR)', does: 'Shows how bright the room is.', is: /photoresistor|\bLDR\b|light sensor/i, not: /snap/i,
    make: (b) => {
      const pin = PINS[b].read[0]!;
      return {
        parts: [part('light', 'Light sensor', { signal: pin })],
        code: lines(`const int SENSOR = ${pin};  // where the sensor and its 10 kΩ resistor meet`, '', 'void setup() {', '  Serial.begin(115200);', '}', '',
          'void loop() {', `  int light = analogRead(SENSOR);  // near 0 in the dark, up to ${most(b)} in bright light`, '  Serial.print("light:");', '  Serial.println(light);', '  delay(100);', '}'),
      };
    },
  },
  {
    id: 'thermistor', name: 'Thermistor (10 kΩ)', does: 'Works out the temperature from a thermistor.', is: /thermistor/i,
    make: (b) => {
      const pin = PINS[b].read[0]!;
      return {
        parts: [part('other', 'Thermistor', { signal: pin }, { power: volts(b) })],
        code: lines(`// One leg of the thermistor goes to ${volts(b) === '5' ? '5V' : '3V3'}. The other goes to pin ${pin}.`, `// A 10 kΩ resistor goes from pin ${pin} to GND.`, `const int SENSOR = ${pin};`, '',
          'void setup() {', '  Serial.begin(115200);', '}', '',
          'void loop() {', `  float share = analogRead(SENSOR) / ${most(b)}.0;  // how much of the supply the resistor gets`, '  if (share > 0.01 && share < 0.99) {             // skip it if a wire is loose', '    float ohms = 10000 * (1 / share - 1);         // the thermistor\'s own ohms', '    // 3950 is on most 10 kΩ thermistors\' data sheets. 298.15 is 25 °C, counted from absolute zero.', '    float degrees = 1 / (log(ohms / 10000) / 3950 + 1 / 298.15) - 273.15;', '    Serial.print("temperature:");', '    Serial.println(degrees);', '  }', '  delay(500);', '}'),
      };
    },
  },
  {
    id: 'tmp36', name: 'Temperature sensor (TMP36)', does: 'Shows the temperature in °C.', is: /TMP36/i,
    make: (b) => {
      const pin = PINS[b].read[0]!;
      return {
        parts: [part('temperature', 'Temperature sensor', { signal: pin })],
        code: lines(`const int SENSOR = ${pin};  // the middle leg`, '', 'void setup() {', '  Serial.begin(115200);', '}', '',
          'void loop() {', `  float volts = analogRead(SENSOR) * ${BOARDS[b].volts.toFixed(1)} / ${most(b)};`, '  float degrees = (volts - 0.5) * 100;  // it gives 0.5 V at 0 °C, and 0.01 V more for each degree', '  Serial.print("temperature:");', '  Serial.println(degrees);', '  delay(500);', '}'),
      };
    },
  },
  {
    id: 'dht11', name: 'Temperature and humidity sensor (DHT11)', does: 'Shows the temperature and how damp the air is.', is: /DHT ?11/i,
    make: (b) => {
      const pin = PINS[b].on[0]!;
      return {
        parts: [part('other', 'DHT11 sensor', { signal: pin }, { power: volts(b) })],
        code: lines(`const int SENSOR = ${pin};  // the sensor's DATA pin`, '', '// Asks the sensor for its readings. Gives false if it doesn\'t answer properly.', 'bool readSensor(float& degrees, int& damp) {', '  byte data[5] = {0, 0, 0, 0, 0};', '  pinMode(SENSOR, OUTPUT);', '  digitalWrite(SENSOR, LOW);         // holding the wire low for 20 ms wakes it', '  delay(20);', '  pinMode(SENSOR, INPUT_PULLUP);', '  if (pulseIn(SENSOR, HIGH, 1000) == 0) {', '    return false;', '  }', '  for (int i = 0; i < 40; i++) {     // then it sends 40 bits', '    long length = pulseIn(SENSOR, HIGH, 1000);', '    if (length == 0) {', '      return false;', '    }', '    data[i / 8] = data[i / 8] * 2;', '    if (length > 45) {               // a long pulse is a 1, a short one is a 0', '      data[i / 8] = data[i / 8] + 1;', '    }', '  }', '  byte sum = data[0] + data[1] + data[2] + data[3];', '  damp = data[0];', '  degrees = data[2] + data[3] / 10.0;', '  return sum == data[4];             // the last byte proves nothing got lost', '}', '',
          'void setup() {', '  Serial.begin(115200);', '}', '',
          'void loop() {', '  float degrees;', '  int damp;', '  delay(2000);                       // it needs a rest between readings', '  if (readSensor(degrees, damp)) {', '    Serial.print("temperature:");', '    Serial.print(degrees);', '    Serial.print(",damp:");', '    Serial.println(damp);', '  } else {', '    Serial.println("No answer from the sensor. Check its wires.");', '  }', '}'),
      };
    },
  },
  {
    id: 'distance', name: 'Distance sensor (HC-SR04)', does: 'Measures how far away something is.', is: /HC-?SR04|ultrasonic/i,
    make: (b) => {
      const [trig, echo] = PINS[b].on as [string, string];
      return {
        parts: [part('distance', 'Distance sensor', { trig, echo }, { power: volts(b) })],
        code: lines(...(volts(b) === '5' ? [] : ['// Use an HC-SR04P, or another that says it runs from 3.3 V.', '// A plain HC-SR04 sends 5 V back, which can kill this board.']), `const int TRIG = ${trig};`, `const int ECHO = ${echo};`, '',
          'void setup() {', '  pinMode(TRIG, OUTPUT);', '  pinMode(ECHO, INPUT);', '  Serial.begin(115200);', '}', '',
          'void loop() {', '  digitalWrite(TRIG, HIGH);                 // asks for one click', '  delayMicroseconds(10);', '  digitalWrite(TRIG, LOW);', '  long time = pulseIn(ECHO, HIGH, 30000);   // how long the echo took. 0 means none came back.', '  if (time > 0) {', '    Serial.print("cm:");', '    Serial.println(time / 58);              // sound takes 58 millionths of a second to go 1 cm and back', '  }', '  delay(100);', '}'),
      };
    },
  },
  {
    id: 'active-buzzer', name: 'Active buzzer', does: 'Beeps twice, then rests.', is: /active buzzer/i,
    make: (b) => {
      const pin = PINS[b].on[0]!;
      return {
        parts: [part('buzzer', 'Active buzzer', { signal: pin })],
        code: lines('// An active buzzer makes its own note. Just switch it on and off.', `const int BUZZER = ${pin};`, '', 'void beep() {', '  digitalWrite(BUZZER, HIGH);', '  delay(80);', '  digitalWrite(BUZZER, LOW);', '  delay(120);', '}', '', 'void setup() {', '  pinMode(BUZZER, OUTPUT);', '}', '', 'void loop() {', '  beep();', '  beep();', '  delay(2000);', '}'),
      };
    },
  },
  {
    id: 'buzzer', name: 'Passive buzzer', does: 'Plays a short tune.', is: /passive buzzer|\bbuzzer\b/i,
    make: (b) => {
      const pin = PINS[b].on[0]!;
      return {
        parts: [part('buzzer', 'Buzzer', { signal: pin })],
        code: lines(`const int BUZZER = ${pin};`, 'const int TUNE[] = {262, 330, 392, 523};  // C, E, G, high C: waves a second', '', 'void setup() {', '  pinMode(BUZZER, OUTPUT);', '}', '',
          'void loop() {', '  for (int note : TUNE) {  // each note in turn', '    tone(BUZZER, note);', '    delay(200);', '  }', '  noTone(BUZZER);', '  delay(2000);', '}'),
      };
    },
  },
  {
    id: 'servo', name: 'Small servo (SG90, MG90S)', does: 'Swings the arm from one side to the other.', is: /\bservo\b|SG90/i,
    make: (b) => {
      const pin = PINS[b].fade[0]!, uno = BOARDS[b].family === 'uno';
      return {
        parts: [part('servo', 'Servo', { signal: pin })], libs: uno ? ['arduino-libraries/Servo@1.2.2'] : [],
        code: uno
          ? lines('#include <Servo.h>', '', `const int SIGNAL = ${pin};  // the servo's orange wire`, 'Servo arm;', '', 'void setup() {', `  arm.attach(SIGNAL);`, '}', '', 'void loop() {', '  arm.write(20);   // degrees, from 0 to 180', '  delay(1000);', '  arm.write(160);', '  delay(1000);', '}')
          : lines(`const int SIGNAL = ${pin};  // the servo's orange wire`, '', '// A servo listens for one pulse every 20 ms. A longer pulse means a bigger angle.', 'void turnTo(int degrees) {', '  int pulse = map(degrees, 0, 180, 544, 2400);  // millionths of a second', '  ledcWrite(SIGNAL, pulse * 16384L / 20000);    // as a share of 20 ms', '}', '', 'void setup() {', '  ledcAttach(SIGNAL, 50, 14);  // 50 pulses a second, in 16384 steps', '}', '', 'void loop() {', '  turnTo(20);   // degrees, from 0 to 180', '  delay(1000);', '  turnTo(160);', '  delay(1000);', '}'),
      };
    },
  },
  {
    id: 'display', name: 'Text display (LCD 16 × 2, I2C)', does: 'Shows a message and counts the seconds.', is: /LCD/i,
    make: (b) => ({
      parts: [part('display', 'Text display', i2c(b), { power: volts(b) })], helper: true,
      code: lines('#include "TextDisplay.h"  // the helper file, in the tab above', '', 'TextDisplay screen;', '', 'void setup() {', '  screen.begin();', '  screen.at(0, 0);  // the first letter of the top line', '  screen.print("Hello!");', '}', '', 'void loop() {', '  screen.at(0, 1);  // the second line', '  screen.print(millis() / 1000);', '  screen.print(" seconds");', '  delay(200);', '}'),
    }),
  },
  {
    id: 'oled', name: 'OLED screen (128 × 64, I2C)', does: 'Shows a message and counts the seconds.', is: /OLED/i,
    make: (b) => ({
      parts: [part('oled', 'OLED screen', i2c(b), { power: volts(b) })], libs: ['adafruit/Adafruit SSD1306@2.5.18'],
      code: lines('#include <Adafruit_SSD1306.h>  // works for screens with an SSD1306 or SSD1309 chip', '', 'Adafruit_SSD1306 screen(128, 64);', '', 'void setup() {', '  screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);  // its address. A few use 0x3D.', '  screen.setTextColor(SSD1306_WHITE);', '}', '',
        'void loop() {', '  screen.clearDisplay();', '  screen.setTextSize(2);', '  screen.setCursor(0, 0);', '  screen.print("Hello!");', '  screen.setCursor(0, 32);', '  screen.print(millis() / 1000);', '  screen.print(" s");', '  screen.display();  // nothing shows until you do this', '  delay(200);', '}'),
    }),
  },
  {
    id: 'motion', name: 'Motion sensor (MPU-6050)', does: 'Shows how it tilts, for the graph.', is: /MPU-?6050|GY-521/i,
    make: (b) => ({
      parts: [part('motion', 'Motion sensor', i2c(b), { power: volts(b) })],
      code: lines('#include <Wire.h>', '', 'const int SENSOR = 0x68;  // its address', '', 'void setup() {', '  Serial.begin(115200);', '  Wire.begin();', '  Wire.beginTransmission(SENSOR);', '  Wire.write(0x6B);  // the sleep setting', '  Wire.write(0);     // 0 wakes it', '  if (Wire.endTransmission() != 0) {', '    Serial.println("No answer from the sensor. Check its wires.");', '  }', '}', '',
        '// Each reading comes as two bytes, the big half first.', 'float readPull() {', '  int16_t raw = Wire.read() << 8;', '  raw |= Wire.read();', '  return raw / 16384.0;  // 1 is the full pull of gravity', '}', '',
        'void loop() {', '  Wire.beginTransmission(SENSOR);', '  Wire.write(0x3B);  // where the readings start', '  Wire.endTransmission(false);', '  Wire.requestFrom(SENSOR, 6);', '  float x = readPull();', '  float y = readPull();', '  float z = readPull();', '  Serial.print("x:");', '  Serial.print(x);', '  Serial.print(",y:");', '  Serial.print(y);', '  Serial.print(",z:");', '  Serial.println(z);', '  delay(50);', '}'),
    }),
  },
  { id: 'pir', name: 'PIR sensor (HC-SR501)', does: 'Tells you when someone moves.', is: /\bPIR\b|HC-?SR501/i, make: yesNo('PIR sensor', 'Someone is moving', 'All still', false, '3.3') },
  { id: 'touch', name: 'Touch sensor (TTP223)', does: 'Tells you when you touch it.', is: /TTP223|touch sensor/i, not: /snap/i, make: yesNo('Touch sensor', 'Touched', 'Not touched', false) },
  { id: 'obstacle', name: 'Infrared obstacle sensor', does: 'Tells you when something is close.', is: /obstacle/i, make: yesNo('Obstacle sensor', 'Something is close', 'Nothing there', true) },
  { id: 'hall', name: 'Hall sensor (magnet switch)', does: 'Tells you when a magnet is near.', is: /\bhall\b/i, make: yesNo('Hall sensor', 'A magnet is near', 'No magnet', true) },
  { id: 'gate', name: 'Slot sensor (light gate)', does: 'Tells you when something is in the slot.', is: /slot sensor|light gate/i, make: yesNo('Slot sensor', 'Something is in the slot', 'The slot is clear', false) },
  {
    id: 'sound', name: 'Sound sensor', does: 'Shows how loud it is, for the graph.', is: /sound sensor/i, not: /snap/i,
    make: (b) => {
      const pin = PINS[b].read[0]!;
      return {
        parts: [part('other', 'Sound sensor (AO pin)', { signal: pin }, { power: volts(b) })],
        code: lines(`const int SENSOR = ${pin};  // the sensor's AO pin`, '', 'void setup() {', '  Serial.begin(115200);', '}', '',
          'void loop() {', `  int lowest = ${most(b)};`, '  int highest = 0;', '  unsigned long start = millis();', '  while (millis() - start < 50) {      // listen for 50 ms', '    int now = analogRead(SENSOR);', '    lowest = min(lowest, now);', '    highest = max(highest, now);', '  }', '  Serial.print("loud:");', '  Serial.println(highest - lowest);    // a bigger swing means a louder sound', '}'),
      };
    },
  },
];

/** The starter for a part in a Sparkbench list. */
export const starterFor = (name: string) => STARTERS.find((s) => s.is.test(name) && !s.not?.test(name));
/** The board a part in a Sparkbench list is, if it is one Voltwren knows. */
export function boardIn(name: string): Board | undefined {
  if (/extension|cable|holder|case\b/i.test(name)) return undefined;
  return /Uno R4|Board V5/i.test(name) ? 'unor4' : /XIAO ESP32-?S3/i.test(name) ? 'xiao' : /ESP32-?C3/i.test(name) && !/maybe/i.test(name) ? 'c3' : /ESP32 ?dev|ESP32-WROOM|DevKit/i.test(name) ? 'esp32' : /Arduino Uno|\bUno R3\b/i.test(name) ? 'uno' : undefined;
}
export function starterProject(s: Starter, board: Board, called = s.name): Omit<Project, 'slug'> {
  const m = s.make(board, called);
  const meta: Meta = { name: `Try the ${s.name.replace(/ \(.*/, '')}`.slice(0, 60), board, lang: 'cpp', libs: m.libs ?? [], maybePatent: false, lesson: null };
  return { meta, wiring: { parts: m.parts }, files: { 'main.ino': m.code, ...(m.helper ? { 'TextDisplay.h': DISPLAY_H } : {}) } };
}

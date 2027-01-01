// Ready-made projects that come out wired and working for any board.
import type { Board, Meta, Project } from '../model/types';
import { led, lines, most, part, PINS, volts } from './starters';
import type { Part } from '../model/types';

export interface Ready { id: string; name: string; what: string; make: (b: Board) => { parts: Part[]; code: string; libs?: string[] }; /** Things to change next. */ next: string[] }
const NEOPIXEL = ['adafruit/Adafruit NeoPixel@1.15.6'];

export const READY: Ready[] = [
  {
    id: 'nightlight', name: 'Night light', what: 'Comes on when the room gets dark, and goes off when it is light again.',
    next: ['Change DARK to make it come on sooner or later.', 'Fade the light up slowly with analogWrite.'],
    make: (b) => {
      const l = PINS[b].on[0]!, s = PINS[b].read[0]!, dark = Math.round(most(b) * 0.3), bright = Math.round(most(b) * 0.4);
      return { parts: [part('light', 'Light sensor', { signal: s }), led(b, 'yellow', 'Night light', l)], code: lines(
        `const int SENSOR = ${s};  // where the light sensor and its 10 kΩ resistor meet`, `const int LIGHT = ${l};`, '',
        `const int DARK = ${dark};    // below this, the light comes on`, `const int BRIGHT = ${bright};  // above this, it goes off. The gap between the two stops it flickering.`, '',
        'void setup() {', '  pinMode(LIGHT, OUTPUT);', '  Serial.begin(115200);', '}', '',
        'void loop() {', '  int room = analogRead(SENSOR);', '  if (room < DARK) {', '    digitalWrite(LIGHT, HIGH);', '  }', '  if (room > BRIGHT) {', '    digitalWrite(LIGHT, LOW);', '  }', '  Serial.print("room:");', '  Serial.println(room);', '  delay(100);', '}') };
    },
  },
  {
    id: 'reaction', name: 'Reaction game', what: 'Wait for the light, then press the button as fast as you can. It tells you your time.',
    next: ['Keep the best time in a variable, and print it when you beat it.', 'Add a second player with another button.'],
    make: (b) => {
      const [l, k] = PINS[b].on as [string, string];
      return { parts: [led(b, 'green', 'Go light', l), part('button', 'Button', { signal: k })], code: lines(
        `const int LIGHT = ${l};`, `const int BUTTON = ${k};  // the other side of the button goes to GND`, '',
        'bool pressed() {', '  return digitalRead(BUTTON) == LOW;', '}', '',
        'void setup() {', '  pinMode(LIGHT, OUTPUT);', '  pinMode(BUTTON, INPUT_PULLUP);', '  Serial.begin(115200);', `  randomSeed(analogRead(${PINS[b].read[1]}));  // an empty pin gives a slightly random number`, '}', '',
        'void loop() {', '  Serial.println("Get ready...");', '  delay(random(1000, 3000));', '  if (pressed()) {', '    Serial.println("Too soon!");', '    delay(1000);', '    return;  // start the round again', '  }', '  digitalWrite(LIGHT, HIGH);', '  unsigned long start = millis();', '  while (!pressed()) {', '    delay(1);', '  }', '  Serial.print("reaction:");', '  Serial.println(millis() - start);  // thousandths of a second', '  digitalWrite(LIGHT, LOW);', '  delay(1500);', '}') };
    },
  },
  {
    id: 'traffic', name: 'Traffic lights', what: 'Three lights in the UK order. Press the button to cross the road.',
    next: ['Flash the amber light instead of holding it steady.', 'Add a buzzer that beeps while it is safe to cross.'],
    make: (b) => {
      const [r, a, g, k] = PINS[b].on as [string, string, string, string];
      return { parts: [led(b, 'red', 'Red light', r), led(b, 'yellow', 'Amber light', a), led(b, 'green', 'Green light', g), part('button', 'Crossing button', { signal: k })], code: lines(
        `const int RED = ${r};`, `const int AMBER = ${a};`, `const int GREEN = ${g};`, `const int BUTTON = ${k};`, '',
        '// Your own instruction: sets all three lights at once. 1 is on, 0 is off.', 'void lights(int red, int amber, int green) {', '  digitalWrite(RED, red);', '  digitalWrite(AMBER, amber);', '  digitalWrite(GREEN, green);', '}', '',
        'void setup() {', '  pinMode(RED, OUTPUT);', '  pinMode(AMBER, OUTPUT);', '  pinMode(GREEN, OUTPUT);', '  pinMode(BUTTON, INPUT_PULLUP);', '  lights(0, 0, 1);', '}', '',
        'void loop() {', '  if (digitalRead(BUTTON) == LOW) {', '    delay(500);', '    lights(0, 1, 0);  // amber: get ready to stop', '    delay(1500);', '    lights(1, 0, 0);  // red: people can cross', '    delay(3000);', '    lights(1, 1, 0);  // red and amber: get ready to go', '    delay(1000);', '    lights(0, 0, 1);  // green: go', '    delay(1000);', '  }', '}') };
    },
  },
  {
    id: 'moodlamp', name: 'Mood lamp', what: 'Turn a dial to slide a colour strip through every colour.',
    next: ['Change 60 to make the lamp dimmer or brighter. Keep it low on USB power.', 'Give each light a slightly different colour: add i * 2000 to colour.'],
    make: (b) => {
      const s = PINS[b].on[0]!, d = PINS[b].read[0]!;
      return { libs: NEOPIXEL, parts: [part('dial', 'Colour dial', { signal: d }), part('strip', 'Lamp', { signal: s }, { lights: '8' })], code: lines(
        '#include <Adafruit_NeoPixel.h>', '', `const int STRIP = ${s};  // the strip's DIN wire`, `const int DIAL = ${d};   // the middle leg`, 'const int LIGHTS = 8;', '', 'Adafruit_NeoPixel strip(LIGHTS, STRIP);', '',
        'void setup() {', '  strip.begin();', '  strip.setBrightness(60);  // 255 is full', '}', '',
        'void loop() {', `  long colour = map(analogRead(DIAL), 0, ${most(b)}, 0, 65535);  // 0 to 65535 goes once round the rainbow`, '  for (int i = 0; i < LIGHTS; i++) {', '    strip.setPixelColor(i, strip.ColorHSV(colour));', '  }', '  strip.show();', '  delay(20);', '}') };
    },
  },
  {
    id: 'dice', name: 'Electronic dice', what: 'Press the button to roll. One to six lights come on.',
    next: ['Make each number a different colour.', 'Slow the roll down as it ends, like a real dice.'],
    make: (b) => {
      const [s, k] = PINS[b].on as [string, string];
      return { libs: NEOPIXEL, parts: [part('strip', 'Dice lights', { signal: s }, { lights: '6' }), part('button', 'Roll button', { signal: k })], code: lines(
        '#include <Adafruit_NeoPixel.h>', '', `const int STRIP = ${s};   // the strip's DIN wire`, `const int BUTTON = ${k};`, '', 'Adafruit_NeoPixel strip(6, STRIP);', '',
        '// Your own instruction: lights the first few lights.', 'void show(int number) {', '  strip.clear();', '  for (int i = 0; i < number; i++) {', '    strip.setPixelColor(i, 255, 90, 0);', '  }', '  strip.show();', '}', '',
        'void setup() {', '  pinMode(BUTTON, INPUT_PULLUP);', '  Serial.begin(115200);', '  strip.begin();', '  strip.setBrightness(40);', '  show(0);', '}', '',
        'void loop() {', '  if (digitalRead(BUTTON) == LOW) {', '    randomSeed(micros());  // the exact moment you press makes the roll random', '    int number = 1;', '    for (int i = 0; i < 12; i++) {  // flick through a few numbers first', '      number = random(1, 7);        // 1 to 6. The top number is never picked.', '      show(number);', '      delay(70);', '    }', '    Serial.print("rolled:");', '    Serial.println(number);', '    delay(300);', '  }', '}') };
    },
  },
  {
    id: 'alarm', name: 'Keep-out alarm', what: 'Beeps and flashes when something comes closer than 20 cm.',
    next: ['Change TOO_CLOSE to guard a bigger space.', 'Make the beeps faster as the thing gets closer.'],
    make: (b) => {
      const [t, e, z, l] = PINS[b].on as [string, string, string, string];
      return { parts: [part('distance', 'Distance sensor', { trig: t, echo: e }, { power: volts(b) }), part('buzzer', 'Buzzer', { signal: z }), led(b, 'red', 'Alarm light', l)], code: lines(
        ...(volts(b) === '3.3' ? ['// This board can only take 3.3 V. Use a sensor marked 3.3 V, such as the HC-SR04P.'] : []),
        `const int TRIG = ${t};`, `const int ECHO = ${e};`, `const int BUZZER = ${z};`, `const int LIGHT = ${l};`, 'const int TOO_CLOSE = 20;  // centimetres', '',
        '// Your own instruction: gives the distance in cm, or 999 if nothing is there.', 'long distance() {', '  digitalWrite(TRIG, HIGH);', '  delayMicroseconds(10);', '  digitalWrite(TRIG, LOW);', '  long time = pulseIn(ECHO, HIGH, 30000);', '  return time == 0 ? 999 : time / 58;  // sound takes 58 millionths of a second for each cm, there and back', '}', '',
        'void setup() {', '  pinMode(TRIG, OUTPUT);', '  pinMode(ECHO, INPUT);', '  pinMode(LIGHT, OUTPUT);', '  Serial.begin(115200);', '}', '',
        'void loop() {', '  long cm = distance();', '  Serial.print("cm:");', '  Serial.println(cm);', '  if (cm < TOO_CLOSE) {', '    digitalWrite(LIGHT, HIGH);', '    tone(BUZZER, 1200);', '    delay(150);', '    digitalWrite(LIGHT, LOW);', '    noTone(BUZZER);', '  }', '  delay(150);', '}') };
    },
  },
  {
    id: 'theremin', name: 'Wave-your-hand instrument', what: 'Shade a light sensor with your hand to slide the note up and down.',
    next: ['Swap LOW_NOTE and HIGH_NOTE, so shadows play high notes.', 'Make it play only the notes of a tune.'],
    make: (b) => {
      const z = PINS[b].on[0]!, s = PINS[b].read[0]!;
      return { parts: [part('light', 'Light sensor', { signal: s }), part('buzzer', 'Buzzer', { signal: z })], code: lines(
        `const int SENSOR = ${s};  // where the light sensor and its 10 kΩ resistor meet`, `const int BUZZER = ${z};`, 'const int LOW_NOTE = 150;    // waves a second', 'const int HIGH_NOTE = 1500;', '',
        'void setup() {', '  Serial.begin(115200);', '}', '',
        'void loop() {', '  int light = analogRead(SENSOR);', `  int note = map(light, 0, ${most(b)}, LOW_NOTE, HIGH_NOTE);`, `  if (light < ${Math.round(most(b) / 20)}) {  // fully covered: be quiet`, '    noTone(BUZZER);', '  } else {', '    tone(BUZZER, note);', '  }', '  Serial.print("note:");', '  Serial.println(note);', '  delay(20);', '}') };
    },
  },
  {
    id: 'roomtemp', name: 'Too hot, too cold', what: 'A blue light when it is cold, green when it is right, and red when it is hot.',
    next: ['Change COLD and HOT to suit your room.', 'Flash the red light when it is over 30 °C.'],
    make: (b) => {
      const [c, g, h] = PINS[b].on as [string, string, string], s = PINS[b].read[0]!;
      return { parts: [part('temperature', 'Temperature sensor', { signal: s }), led(b, 'blue', 'Cold light', c), led(b, 'green', 'Just right light', g), led(b, 'red', 'Hot light', h)], code: lines(
        `const int SENSOR = ${s};`, `const int BLUE = ${c};`, `const int GREEN = ${g};`, `const int RED = ${h};`, 'const float COLD = 18;  // °C', 'const float HOT = 25;', '',
        'void setup() {', '  pinMode(BLUE, OUTPUT);', '  pinMode(GREEN, OUTPUT);', '  pinMode(RED, OUTPUT);', '  Serial.begin(115200);', '}', '',
        'void loop() {', `  float volts = analogRead(SENSOR) * ${volts(b) === '5' ? '5.0' : '3.3'} / ${most(b)};`, '  float temp = (volts - 0.5) * 100;  // the sensor gives 0.5 V at 0 °C, and 0.01 V more for each degree', '  digitalWrite(BLUE, temp < COLD);', '  digitalWrite(GREEN, temp >= COLD && temp <= HOT);', '  digitalWrite(RED, temp > HOT);', '  Serial.print("temp:");', '  Serial.println(temp);', '  delay(500);', '}') };
    },
  },
];

export const NOTES = 'notes.txt';
export function readyProject(r: Ready, board: Board): Omit<Project, 'slug'> {
  const m = r.make(board);
  const meta: Meta = { name: r.name, board, lang: 'cpp', libs: m.libs ?? [], maybePatent: false, lesson: null };
  return { meta, wiring: { parts: m.parts }, files: { 'main.ino': m.code, [NOTES]: `${r.what}\n\nThings to try:\n${r.next.map((n) => `- ${n}`).join('\n')}\n` } };
}

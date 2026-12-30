import { duties, goal, near, pinAt, readings, switches } from './goals';
import { P } from './learn';
import type { Lesson } from './types';

export const BUGS: Lesson[] = [
  {
    id: 'bug-semicolon', set: 'bug', title: '1. The missing full stop', board: 'uno', lang: 'cpp',
    intro: 'This should blink a light. It won\'t even build.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'red' })],
    code: `
const int LIGHT = 13;

void setup() {
  pinMode(LIGHT, OUTPUT);
}

void loop() {
  digitalWrite(LIGHT, HIGH);
  delay(500);
  digitalWrite(LIGHT, LOW);
  delay(500);
}
`,
    acts: [], ms: 3000, goals: [goal('The light blinks', (r) => switches(r, 13) >= 4)],
    bug: {
      right: 'delay(500);\n  digitalWrite(LIGHT, LOW);', wrong: 'delay(500)\n  digitalWrite(LIGHT, LOW);', symptom: 'The build stops with an error.',
      hints: ['Press Run and read the message. Which line does it name?', 'Every instruction in C++ ends with the same symbol.', 'Look at the end of the first delay line.'],
      answer: 'The first delay(500) had no semicolon. C++ uses ; to know where an instruction ends, so it ran two instructions together and gave up.',
    },
  },
  {
    id: 'bug-spelling', set: 'bug', title: '2. Nearly the right word', board: 'uno', lang: 'cpp',
    intro: 'The light should come on. The board doesn\'t know one of these words.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'yellow' })],
    code: `
const int LIGHT = 13;

void setup() {
  pinMode(LIGHT, OUTPUT);
  digitalWrite(LIGHT, HIGH);
}

void loop() {
}
`,
    acts: [], ms: 1000, goals: [goal('The light comes on', (r) => pinAt(r, 900, 13).level === 1)],
    bug: {
      right: 'digitalWrite(LIGHT', wrong: 'digitalwrite(LIGHT', symptom: 'The build stops with an error.',
      hints: ['Capital letters matter in code.', 'Compare the two instructions inside setup(). How does pinMode use a capital?', 'One word is all small letters.'],
      answer: 'digitalwrite needed a capital W: digitalWrite. To the computer, "w" and "W" are different letters, so these are different words.',
    },
  },
  {
    id: 'bug-bracket', set: 'bug', title: '3. The door left open', board: 'uno', lang: 'cpp',
    intro: 'The light should be on while you hold the button.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'blue' }), P('btn', 'button', 'Button', '2')],
    code: `
const int LIGHT = 13;
const int BUTTON = 2;

void setup() {
  pinMode(LIGHT, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
}

void loop() {
  if (digitalRead(BUTTON) == LOW) {
    digitalWrite(LIGHT, HIGH);
  } else {
    digitalWrite(LIGHT, LOW);
  }
}
`,
    acts: [{ ms: 500, set: { btn: 1 } }, { ms: 1000, set: { btn: 0 } }], ms: 1500,
    goals: [goal('The light follows the button', (r) => !pinAt(r, 400, 13).level && pinAt(r, 900, 13).level === 1 && !pinAt(r, 1400, 13).level)],
    bug: {
      right: 'digitalWrite(LIGHT, LOW);\n  }\n}', wrong: 'digitalWrite(LIGHT, LOW);\n}', symptom: 'The build stops with an error.',
      hints: ['Curly brackets come in pairs.', 'Count the { and count the }. Are there the same number?', 'The "else" opens a block. Where does it close?'],
      answer: 'The "else" block never closed. Each { needs a }. Lining each } up under the line that opened it makes a missing one easy to see.',
    },
  },
  {
    id: 'bug-pinmode', set: 'bug', title: '4. The light that won\'t shine', board: 'uno', lang: 'cpp',
    intro: 'It builds and runs, but the light never blinks. Now there is no error to help you.',
    parts: [P('led', 'led', 'Light', '7', { colour: 'green' })],
    code: `
const int LIGHT = 7;

void setup() {
  pinMode(LIGHT, OUTPUT);
}

void loop() {
  digitalWrite(LIGHT, HIGH);
  delay(300);
  digitalWrite(LIGHT, LOW);
  delay(300);
}
`,
    acts: [], ms: 2000, goals: [goal('The light on pin 7 blinks', (r) => switches(r, 7) >= 4)],
    bug: {
      right: 'pinMode(LIGHT, OUTPUT);', wrong: 'pinMode(LIGHT, INPUT);', symptom: 'It runs, but the light stays off.',
      hints: ['The loop() looks fine. Check setup().', 'Is the pin meant to listen or to send?', 'INPUT listens. What is the opposite?'],
      answer: 'The pin was set to INPUT, so it listened instead of sending power. A light needs OUTPUT.',
    },
  },
  {
    id: 'bug-delay', set: 'bug', title: '5. Too fast to see', board: 'uno', lang: 'cpp',
    intro: 'This light should blink once a second. It looks dim and never seems to go off.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'orange' })],
    code: `
const int LIGHT = 13;

void setup() {
  pinMode(LIGHT, OUTPUT);
}

void loop() {
  digitalWrite(LIGHT, HIGH);
  delay(500);
  digitalWrite(LIGHT, LOW);
  delay(500);
}
`,
    acts: [], ms: 4000, goals: [goal('The light is on for half a second and off for half a second', (r) => { const d = duties(r, 13); return switches(r, 13) >= 6 && near(d.reduce((a, b) => a + b, 0) / d.length, 0.5, 0.1); })],
    bug: {
      right: 'delay(500);\n}', wrong: 'delay(5);\n}', symptom: 'The light hardly ever goes off.',
      hints: ['How long is the light off for?', 'delay() counts in thousandths of a second.', 'Compare the two delays.'],
      answer: 'The second wait was 5 milliseconds, not 500. The light did go off, but only for 1/200 of a second, which is too short to see.',
    },
  },
  {
    id: 'bug-equals', set: 'bug', title: '6. One equals sign too few', board: 'uno', lang: 'cpp',
    intro: 'The light should only come on when you press the button. It is always on.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'red' }), P('btn', 'button', 'Button', '2')],
    code: `
const int LIGHT = 13;
const int BUTTON = 2;

void setup() {
  pinMode(LIGHT, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
}

void loop() {
  int up = digitalRead(BUTTON);
  int pressed = 1 - up;
  if (pressed == 1) {
    digitalWrite(LIGHT, HIGH);
  } else {
    digitalWrite(LIGHT, LOW);
  }
}
`,
    acts: [{ ms: 500, set: { btn: 1 } }, { ms: 1000, set: { btn: 0 } }], ms: 1500,
    goals: [goal('The light is off until you press', (r) => !pinAt(r, 400, 13).level && !pinAt(r, 1400, 13).level), goal('The light is on while you press', (r) => pinAt(r, 900, 13).level === 1)],
    bug: {
      right: 'if (pressed == 1)', wrong: 'if (pressed = 1)', symptom: 'The light is on all the time.',
      hints: ['The "if" always says yes. Why?', 'What is the difference between = and == ?', 'One of them stores a number. The other compares two numbers.'],
      answer: 'A single = puts 1 into "pressed", so the answer was always yes. To compare, use two: ==. Every programmer makes this mistake.',
    },
  },
  {
    id: 'bug-pullup', set: 'bug', title: '7. The backwards button', board: 'uno', lang: 'cpp',
    intro: 'The light should come on when you press. It goes off instead.',
    parts: [P('led', 'led', 'Light', '13', { colour: 'white' }), P('btn', 'button', 'Button', '2')],
    code: `
const int LIGHT = 13;
const int BUTTON = 2;

void setup() {
  pinMode(LIGHT, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
}

void loop() {
  if (digitalRead(BUTTON) == LOW) {
    digitalWrite(LIGHT, HIGH);
  } else {
    digitalWrite(LIGHT, LOW);
  }
}
`,
    acts: [{ ms: 500, set: { btn: 1 } }, { ms: 1000, set: { btn: 0 } }], ms: 1500,
    goals: [goal('The light is on only while you press', (r) => !pinAt(r, 400, 13).level && pinAt(r, 900, 13).level === 1 && !pinAt(r, 1400, 13).level)],
    bug: {
      right: '(BUTTON) == LOW', wrong: '(BUTTON) == HIGH', symptom: 'The light does the opposite of what you want.',
      hints: ['What does the pin read when nobody presses the button?', 'INPUT_PULLUP holds the pin HIGH. Pressing joins it to GND.', 'So what does "pressed" read as?'],
      answer: 'With INPUT_PULLUP, a pressed button reads LOW. The code tested for HIGH, which means "not pressed".',
    },
  },
  {
    id: 'bug-decimals', set: 'bug', title: '8. The lost decimals', board: 'uno', lang: 'cpp',
    intro: 'This thermometer only ever shows −50, 50, 150 and so on. The sensor is fine.',
    parts: [P('temp', 'temperature', 'Temperature sensor', 'A0')],
    code: `
void setup() {
  Serial.begin(115200);
}

void loop() {
  float volts = analogRead(A0) * 5.0 / 1024;
  float degrees = (volts - 0.5) * 100;
  Serial.print("temperature:");
  Serial.println(degrees);
  delay(200);
}
`,
    acts: [{ ms: 0, set: { temp: 24 } }], ms: 2000,
    goals: [goal('It prints about 24 degrees', (r) => { const t = readings(r, 'temperature'); return t.length > 5 && near(t.at(-1)!, 24, 1); })],
    bug: {
      right: '* 5.0 / 1024', wrong: '* 5 / 1024', symptom: 'The temperature is wildly wrong.',
      hints: ['Print volts as well. Is it ever anything but a whole number?', 'When C++ divides one whole number by another, it throws the fraction away.', 'How do you tell C++ that 5 may have decimals?'],
      answer: 'analogRead() * 5 / 1024 uses only whole numbers, so 0.74 became 0. Writing 5.0 makes C++ keep the decimals.',
    },
  },
  {
    id: 'bug-loop', set: 'bug', title: '9. The counter that never counts', board: 'uno', lang: 'cpp',
    intro: 'It should count 1, 2, 3 and so on. It prints 1 for ever.',
    parts: [],
    code: `
int count = 0;

void setup() {
  Serial.begin(115200);
}

void loop() {
  count = count + 1;
  Serial.print("count:");
  Serial.println(count);
  delay(200);
}
`,
    acts: [], ms: 2000,
    goals: [goal('It counts up by one each time', (r) => { const c = readings(r, 'count'); return c.length > 5 && c.every((x, i) => x === i + 1); })],
    bug: {
      right: 'void loop() {\n  count = count + 1;', wrong: 'void loop() {\n  int count = 0;\n  count = count + 1;', symptom: 'It prints 1 every time.',
      hints: ['How many times does the code make a box called "count"?', 'A box made inside loop() is thrown away at the end of loop().', 'Which "int count" line should go?'],
      answer: 'The line "int count = 0;" inside loop() made a new, empty box every time round. Keep only the one at the top of the file, which lasts as long as the program.',
    },
  },
  {
    id: 'bug-fade', set: 'bug', title: '10. The loop that never starts', board: 'uno', lang: 'cpp',
    intro: 'The light should fade up smoothly from dark to bright, again and again. It stays dark.',
    parts: [P('led', 'led', 'Light', '9', { colour: 'blue' })],
    code: `
const int LIGHT = 9;

void setup() {
  pinMode(LIGHT, OUTPUT);
}

void loop() {
  for (int bright = 0; bright <= 255; bright = bright + 5) {
    analogWrite(LIGHT, bright);
    delay(20);
  }
}
`,
    acts: [], ms: 1000,
    goals: [goal('One smooth fade from dark to full brightness', (r) => { const d = duties(r, 9).slice(5, 95); return Math.max(...d) > 0.85 && d.every((x, i) => i === 0 || x >= d[i - 1]! - 0.03); })],
    bug: {
      right: 'bright <= 255;', wrong: 'bright >= 255;', symptom: 'The light never comes on.',
      hints: ['The middle part of a "for" line is a question. The loop runs while the answer is yes.', 'bright starts at 0. What is the answer to the question the first time?', 'Which way should the arrow point?'],
      answer: 'The question was "is bright 255 or more?" It starts at 0, so the answer was no straight away and the loop never ran. It needs <=, which means "255 or less".',
    },
  },
  {
    id: 'bug-colon', set: 'bug', title: 'Python 1. The missing colon', board: 'esp32', lang: 'python',
    intro: 'This should blink. Python stops before it starts.',
    parts: [P('led', 'led', 'Light', '2', { colour: 'blue' })],
    code: `
from machine import Pin
from time import sleep

light = Pin(2, Pin.OUT)

while True:
    light.on()
    sleep(0.3)
    light.off()
    sleep(0.3)
`,
    acts: [], ms: 2000, goals: [goal('The light blinks', (r) => switches(r, 2) >= 4)],
    bug: {
      right: 'while True:', wrong: 'while True', symptom: 'Python says SyntaxError.',
      hints: ['Read which line the message names.', 'What must come at the end of a line that starts a block?', 'if, else, while, for and def all need it.'],
      answer: '"while True" needs a colon at the end. The colon tells Python that a block of lines comes next.',
    },
  },
  {
    id: 'bug-indent', set: 'bug', title: 'Python 2. In the wrong block', board: 'esp32', lang: 'python',
    intro: 'It should blink for ever. It comes on and stays on.',
    parts: [P('led', 'led', 'Light', '2', { colour: 'green' })],
    code: `
from machine import Pin
from time import sleep

light = Pin(2, Pin.OUT)

while True:
    light.on()
    sleep(0.3)
    light.off()
    sleep(0.3)
`,
    acts: [], ms: 2000, goals: [goal('The light blinks', (r) => switches(r, 2) >= 4)],
    bug: {
      right: '    light.off()\n    sleep(0.3)\n', wrong: 'light.off()\nsleep(0.3)\n', symptom: 'The light never goes off.',
      hints: ['Which lines does "while True" repeat?', 'Python uses the spaces at the start of a line to decide.', 'Two lines have no spaces in front.'],
      answer: 'The last two lines had lost their four spaces, so they were outside the loop. "while True" never ends, so Python never reached them.',
    },
  },
  {
    id: 'bug-text', set: 'bug', title: 'Python 3. Words are not numbers', board: 'esp32', lang: 'python',
    intro: 'It should print the button\'s value with a label. It stops with an error.',
    parts: [P('btn', 'button', 'Button', '4')],
    code: `
from machine import Pin
from time import sleep_ms

button = Pin(4, Pin.IN, Pin.PULL_UP)

while True:
    print("button:" + str(button.value()))
    sleep_ms(200)
`,
    acts: [{ ms: 1000, set: { btn: 1 } }], ms: 2000,
    goals: [goal('It prints button:1, then button:0 when pressed', (r) => { const v = readings(r, 'button'); return v[0] === 1 && v.at(-1) === 0; })],
    bug: {
      right: 'str(button.value())', wrong: 'button.value()', symptom: 'Python says TypeError.',
      hints: ['The + here joins two things. What kind of thing is each one?', '"button:" is text. button.value() is a number.', 'str() turns a number into text.'],
      answer: 'Python won\'t join text and a number with +. Wrap the number in str() to turn it into text first.',
    },
  },
];

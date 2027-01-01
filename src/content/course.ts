// Build it yourself: the person makes the project, types each line, guesses what it will do, then runs it.
// Together the tutorials use every part of Voltwren.
import type { Board, Meta, Part, Project } from '../model/types';
import { led, most, part, PINS, volts } from './starters';

/** What the panel knows, for steps that tick themselves. */
export interface Now {
  p: Project; done: Set<string>; running: string; stepping: boolean; rewound: boolean; checked: boolean; listening: boolean; tab: string;
}
export type CourseStep =
  /** Put a part in the pin list. */
  | { do: 'part'; part: Part; say: string; why: string }
  /** Type the next lines: all the ones in the program marked with this step's number. */
  | { do: 'type'; say: string }
  /** Guess, then run. `then` says what happened. */
  | { do: 'run'; ask: string; options: string[]; right: number; act?: string; then: string }
  /** Use part of Voltwren. Ticks itself when `ok` is there, or else the person says when it's done. */
  | { do: 'use'; say: string; how: string[]; why: string; go?: { label: string; tab?: string; page?: string }; ok?: (n: Now) => boolean; libs?: string[]; board?: true };
export interface Made { parts?: Part[]; code: string; steps: CourseStep[] }
export interface Tutorial { id: string; title: string; what: string; teaches: string; make: (b: Board) => Made }

const type = (say: string): CourseStep => ({ do: 'type', say });
const run = (ask: string, options: string[], right: number, then: string, act?: string): CourseStep => ({ do: 'run', ask, options, right, then, act });
const use = (say: string, how: string[], why: string, more: Partial<Extract<CourseStep, { do: 'use' }>> = {}): CourseStep => ({ do: 'use', say, how, why, ...more });
const add = (x: Part, say: string, why: string): CourseStep => ({ do: 'part', part: x, say, why });
const NEOPIXEL = 'adafruit/Adafruit NeoPixel@1.15.6';
const bench = { label: 'Open the Bench', tab: 'bench' };

// In each program, "2|" is a line that arrives at the second typing step, "1-4|" goes away again at the fourth, and "0|" is there from the start.
export const COURSE: Tutorial[] = [
  {
    id: 'build-hello', title: '1. Hello, world', what: 'The first program everyone writes. The board says hello, in words you typed. It needs no parts.', teaches: 'Typing code, Run, the serial monitor',
    make: () => ({
      code: `
1|void setup() { ~ setup() runs once, when the board gets power. The curly bracket { opens its list of jobs.
2|  Serial.begin(115200); ~ Opens the line between the board and your computer. 115200 is how fast they talk. The semicolon ends the instruction, like a full stop.
3|  Serial.println("Hello, world"); ~ Sends the words in the quotes. "ln" means "then start a new line".
1|} ~ Closes the list. Every { needs its own }. Voltwren types the second one for you.
1|
1|void loop() { ~ loop() runs again and again, for as long as the board has power. It is empty for now.
4|  Serial.println("Still here"); ~ The same instruction, in the part that repeats.
4|  delay(1000); ~ Waits 1000 thousandths of a second, which is one second.
1|}
`,
      steps: [
        type('Every Arduino program has these two parts. Type them on the empty page on the left.'),
        type('Put this line inside setup(), between the curly brackets.'),
        type('Say hello. This goes under the last line you typed.'),
        run('How many times will it say hello?', ['Once', 'Once a second', 'For ever, very fast'], 0, 'Once, because setup() runs once. Look in the serial monitor, under your code. That is everything the board says.'),
        type('Now say something in loop().'),
        run('What will the monitor show this time?', ['Hello, then "Still here" again and again', 'Only "Still here"', 'Only Hello'], 0, 'setup() ran once, then loop() took over.'),
        use('Make it say something of your own.', ['Press Stop.', 'Change the words Hello, world. Keep the quotes.', 'Press Run again.'], 'You have written, run and changed a program. Everything else builds on this.', { ok: (n) => n.running === 'running' && [...(n.p.files['main.ino'] ?? '').matchAll(/Serial\.println\("([^"\n]+)"\)/g)].some((m) => m[1] !== 'Hello, world' && m[1] !== 'Still here') }),
      ],
    }),
  },
  {
    id: 'build-light', title: '2. Your first light', what: 'Start with nothing. Add a light, then write the program that blinks it.', teaches: 'Parts, typing code, Run',
    make: (b) => {
      const pin = PINS[b].on[0]!;
      return {
        code: `
1|const int LIGHT = ${pin}; ~ Gives pin ${pin} a name. "int" means a whole number. "const" means it never changes. The semicolon ends the instruction, like a full stop.
1|
2|void setup() { ~ Runs once, at the start.
3|  pinMode(LIGHT, OUTPUT); ~ Tells the board that this pin sends power out.
2|} 
2|
2|void loop() { ~ Runs again and again.
4|  digitalWrite(LIGHT, HIGH); ~ Turns the pin on. HIGH means on.
5-7|  delay(1000); ~ Waits 1000 thousandths of a second, which is one second.
7|  delay(200); ~ Waits a fifth of a second.
5|  digitalWrite(LIGHT, LOW); ~ Turns the pin off. LOW means off.
6-7|  delay(1000); ~ Waits again, with the light off.
7|  delay(200); ~ The wait with the light off. It is shorter now too.
2|}
`,
        steps: [
          add(led(b, 'red', 'Light', pin), `Add an LED, and put it on pin ${pin}.`, 'An LED is a small light. The list tells Voltwren what you have wired, so it can simulate it and warn you about mistakes.'),
          type('Type this line at the top of the empty page on the left.'),
          type('Now the two parts that every Arduino program has. Leave a gap inside each one.'),
          type('Put this line inside setup().'),
          type('Put this line inside loop(). It is the first one you will see working.'),
          run('What will the light do?', ['Blink on and off', 'Come on and stay on', 'Nothing'], 1, 'It came on and stayed on. loop() keeps turning it on, and nothing turns it off.'),
          type('Add a wait, then turn the light off.'),
          run('What will it look like now?', ['A steady blink', 'On nearly all the time', 'Off all the time'], 1, 'It is on for a second, then off for far less than a thousandth of a second, because loop() starts again at once. Your eye can\'t see the gap.'),
          type('Add a wait after the light goes off.'),
          run('And now?', ['A slow blink', 'A very fast blink', 'No change'], 0, 'One second on, one second off. Every blinking thing you will ever make works like this.'),
          type('Change both waits from 1000 to 200.'),
          run('What changes?', ['It blinks five times as fast', 'It blinks five times as slowly', 'It gets dimmer'], 0, '200 is a fifth of 1000, so it blinks five times as fast. You wrote the whole program yourself.'),
        ],
      };
    },
  },
  {
    id: 'build-listen', title: '3. Listen to the board', what: 'Make the board talk to you, draw a graph, and answer it back.', teaches: 'Serial monitor, graph, saving a run',
    make: () => ({
      code: `
1|int count = 0; ~ A box called count, with 0 in it. It is above loop(), so it keeps its number each time round.
0|
0|void setup() {
0|  Serial.begin(115200);
0|}
0|
0|void loop() {
0-2|  Serial.println("Still here");
1|  count = count + 1; ~ Takes the number out, adds 1, and puts it back.
2|  Serial.print("count:"); ~ Sends the name and a colon. There is no "ln", so the next thing goes on the same line.
2|  Serial.println(count); ~ Sends the number in the box. No quotes this time: quotes would send the word "count".
3|  if (Serial.read() == 'r') { ~ Reads one letter that you sent. Two equals signs ask "is it the same?".
3|    count = 0; ~ Only happens when the letter was r.
3|  }
0|  delay(1000);
0|}
`,
      steps: [
        type('Count how many times loop() has run. The box goes above loop(), and the sum goes inside it.'),
        type('Swap "Still here" for the count.'),
        run('What will it print?', ['count:1, count:2, count:3', 'count:count', 'count:1 every time'], 0, 'The number goes up by one each time. A name, a colon and a number is special in Voltwren: it draws a graph.'),
        use('Look at your graph.', ['Press Run, if it isn\'t running.', 'Open the Bench and go down to Live graph.', 'Press Save run to keep it.'], 'A saved run stays with the project, so you can compare it with another one later. It also opens in Excel.', { go: bench, ok: (n) => n.done.has('did-save-run') }),
        type('Talk back to it. This goes before the delay.'),
        run('You will send the letter r. What should happen?', ['The count starts again from 1', 'The program stops', 'It prints r'], 0, 'Your letter went to the board, and the program acted on it. You can control anything this way.', 'While it runs, type r in "Type to your program" and press Enter.'),
        use('Know where to listen to a real board.', ['Plug in the board and press Upload.', 'Voltwren starts listening by itself.', 'If it stops, press Listen to the board, above the messages.', 'If you see rubbish, the Speed is wrong. It must match Serial.begin().'], 'The simulator and the real board use the same monitor, so you already know how it works.', { board: true, ok: (n) => n.listening }),
      ],
    }),
  },
  {
    id: 'build-button', title: '4. Ask a question with a button', what: 'The board listens to a button and decides what to do.', teaches: 'Inputs, if and else',
    make: (b) => {
      const [l, k] = PINS[b].on as [string, string];
      return {
        parts: [led(b, 'green', 'Light', l)],
        code: `
0|const int LIGHT = ${l};
1|const int BUTTON = ${k}; ~ The button's pin. The button's other side goes to GND.
0|
0|void setup() {
0|  Serial.begin(115200);
0|  pinMode(LIGHT, OUTPUT);
1|  pinMode(BUTTON, INPUT_PULLUP); ~ This pin listens. PULLUP holds it at HIGH until the button joins it to GND.
0|}
0|
0|void loop() {
2|  int button = digitalRead(BUTTON); ~ Reads the pin. The answer is 1 (HIGH) or 0 (LOW).
2|  Serial.println(button); ~ Shows you the answer. Always look at what a part really says before you use it.
3|  if (button == LOW) { ~ Asks a question. The lines in { } run only if the answer is yes.
3|    digitalWrite(LIGHT, HIGH);
4|  } else { ~ "else" means "if the answer was no".
4|    digitalWrite(LIGHT, LOW);
3|  }
2|  delay(50); ~ Reads 20 times a second. That is plenty for a finger.
0|}
`,
        steps: [
          add(part('button', 'Button', { signal: k }), `Add a push button on pin ${k}. The light is there already.`, 'A button joins two wires while you press it.'),
          type('Name the button\'s pin, and tell the board to listen to it.'),
          type('Read the button in loop(), and print what it says.'),
          run('You will hold the button. What does it print while you press?', ['1', '0', 'pressed'], 1, 'It prints 0 while you press. That feels backwards. The pin rests at 1, and the button joins it to GND, which is 0.', 'Hold the button down, then let go. Watch the serial monitor.'),
          type('Use the answer: turn the light on when the button reads LOW.'),
          run('Press the button, then let go. What does the light do?', ['On while you press, then off', 'Comes on and stays on', 'Nothing'], 1, 'Nothing in your program turns it off. A computer does only what you wrote.', 'Press the button once.'),
          type('Say what to do when the button isn\'t pressed.'),
          run('And now?', ['On while you press, then off', 'Comes on and stays on', 'Off while you press'], 0, 'Now there is an answer for both yes and no. Doors, alarms and games all work this way.', 'Press the button and let go.'),
        ],
      };
    },
  },
  {
    id: 'build-dial', title: '5. Turn a dial, fade a light', what: 'Read a number from the real world and turn it into brightness.', teaches: 'Analogue pins, map, the graph, multimeter, current',
    make: (b) => {
      const d = PINS[b].read[0]!, l = PINS[b].fade[0]!, top = most(b), V = volts(b);
      return {
        code: `
1|const int DIAL = ${d}; ~ The dial's middle leg. This pin can measure volts, not only on and off.
3|const int LIGHT = ${l}; ~ A pin that can fade.
1|
1|void setup() {
1|  Serial.begin(115200);
3|  pinMode(LIGHT, OUTPUT);
1|}
1|
1|void loop() {
2|  int turned = analogRead(DIAL); ~ Measures the volts on the pin. 0 V gives 0, and ${V} V gives ${top}.
4|  int bright = map(turned, 0, ${top}, 0, 255); ~ Changes the scale: 0 to ${top} becomes 0 to 255, because analogWrite wants 0 to 255.
4|  analogWrite(LIGHT, bright); ~ Sets how bright the light is. 0 is off and 255 is full.
2|  Serial.print("dial:");
2|  Serial.println(turned);
2|  delay(50);
1|}
`,
        steps: [
          add(part('dial', 'Dial', { signal: d }), `Add a dial on pin ${d}.`, 'Its middle leg gives anything from 0 V to full power as you turn it.'),
          type('Name the dial\'s pin, open the line to the computer, and make an empty loop().'),
          type('Read the dial and print it.'),
          run(`The dial is half way round. Roughly what number will you see?`, ['50', String(Math.round(top / 2)), String(top)], 1, `About half of ${top}. Turn the dial to both ends, and watch the numbers and the graph.`, 'Turn the dial while it runs.'),
          use('Measure it with the multimeter.', ['On the Bench, open Multimeter.', 'Put the black probe on GND and the red probe on the dial\'s middle leg.', 'Turn the dial and watch the volts.'], `The meter shows volts, and analogRead shows the same thing as a number: volts ÷ ${V} × ${top}. Do the same with your own meter on a real circuit.`, { go: bench }),
          add(led(b, 'yellow', 'Light', l), `Add an LED on pin ${l}.`, 'Only some pins can fade. This is one of them.'),
          type('Name the light\'s pin and set it up.'),
          type('Turn the reading into a brightness.'),
          run('What will the dial do to the light?', ['Switch it on and off', 'Fade it up and down', 'Change its colour'], 1, 'Turning it up gives a bigger number, and map() makes that a brighter light.', 'Turn the dial from one end to the other.'),
          use('See the current move.', ['Keep the program running.', 'On the Bench, look at Current in the wires.', 'Turn the dial up and down.'], 'A brighter light takes more current, so the dots go faster. Show the sums, on the light\'s card, explains where the number comes from.', { go: bench }),
        ],
      };
    },
  },
  {
    id: 'build-bug', title: '6. Find out what went wrong', what: 'Break a program on purpose, then use each tool that finds faults.', teaches: 'Mistakes, "Why isn\'t it working?", Step, Rewind, History',
    make: (b) => {
      const [l, k] = PINS[b].on as [string, string];
      return {
        parts: [led(b, 'red', 'Light', l), part('button', 'Button', { signal: k })],
        code: `
0|const int LIGHT = ${l};
0|const int BUTTON = ${k};
0|int presses = 0;
0|
0|void setup() {
0|  Serial.begin(115200);
0|  pinMode(LIGHT, OUTPUT);
0|  pinMode(BUTTON, INPUT_PULLUP);
0|}
0|
0|void loop() {
0|  if (digitalRead(BUTTON) == LOW) {
0|    presses = presses + 1;
0|    Serial.print("presses:");
0|    Serial.println(presses);
0|    delay(300);
0|  }
1-2|  if (presses = 3) { ~ This line has a mistake, on purpose. It should turn the light on after three presses.
2|  if (presses == 3) { ~ Two equals signs compare. One equals sign stores.
1|    digitalWrite(LIGHT, HIGH);
1|  }
0|}
`,
        steps: [
          type('The program counts button presses. Add these lines, exactly as they are, mistake and all.'),
          run('The light should wait for three presses. What will really happen?', ['It waits for three presses', 'It comes on at once', 'The program won\'t build'], 1, 'It came on at once, and nobody pressed anything. The program builds without a complaint, so the fault is in what it says, not how it is spelled.'),
          use('Ask Voltwren why.', ['Press "Why isn\'t it working?" at the top.', 'If you have no board plugged in, press "I only use the simulator".', 'Read the line it points to.'], 'It found the single =. That puts 3 in the box instead of asking whether 3 is there.', { ok: (n) => n.checked }),
          use('Watch it happen, one line at a time.', ['Come back to this tab, and press Step at the top.', 'Press Next line a few times.', 'Watch the box called presses jump to 3.'], 'Step runs one line, then waits. It is the best way to see what a program really does.', { ok: (n) => n.stepping }),
          type('Stop the program, and fix the line.'),
          run('Press the button three times. When does the light come on?', ['At the third press', 'At the first press', 'Never'], 0, 'Fixed. The count reaches 3, and only then is the answer yes.', 'Press the button three times.'),
          use('Go back in time.', ['Keep it running after the light has come on.', 'On the Bench, press Change before, in the Rewind box.', 'See exactly what changed, and when.'], 'Rewind keeps the last minute. Use it when something happens too fast to see.', { go: bench, ok: (n) => n.rewound }),
          use('Find your older versions.', ['Open History.', 'Each time you press Run, Voltwren keeps a copy.', 'Go back to any of them, and come back again.'], 'You can try anything, because you can always undo it. In the More menu, "Go back to the last version that worked" does it in one press.', { go: { label: 'Open History', tab: 'history' }, ok: (n) => n.tab === 'history' }),
        ],
      };
    },
  },
  {
    id: 'build-library', title: '7. Use a library', what: 'Add code that someone else wrote, and run a colour light strip with it.', teaches: 'Libraries, colour strips, for loops, light shows',
    make: (b) => {
      const s = PINS[b].on[0]!;
      return {
        code: `
1|#include <Adafruit_NeoPixel.h> ~ Brings the library into your program. This line has no semicolon.
1|
1|const int LIGHTS = 8;
1|Adafruit_NeoPixel strip(LIGHTS, ${s}); ~ Makes a strip with 8 lights on pin ${s}. From now on, "strip." gives it orders.
1|
1|void setup() {
1|  strip.begin(); ~ Gets the strip ready.
1|  strip.setBrightness(60); ~ Keeps it dim. 255 is full, and too much for a USB socket with a long strip.
1|}
1|
1|void loop() {
3|  for (int i = 0; i < LIGHTS; i++) { ~ Counts i from 0 to 7. The lines in { } run once for each number.
2-3|  strip.setPixelColor(0, 255, 0, 0); ~ Light number 0, then how much red, green and blue, from 0 to 255. Counting starts at 0.
3|    strip.setPixelColor(i, 255, 0, 0); ~ Light number i. It is a different light each time round.
2-3|  strip.show(); ~ Nothing changes until you say show().
4|    strip.show(); ~ Shows each light as soon as it is set.
4|    delay(100);
3|  }
3-4|  strip.show();
4|  strip.clear(); ~ Sets every light to off, ready to start again.
1|}
`,
        steps: [
          add(part('strip', 'Light strip', { signal: s }, { lights: '8' }), `Add a colour LED strip on pin ${s}, with 8 lights.`, 'Every light on the strip has its own tiny chip. One wire tells them all what to do.'),
          use('Add the library.', ['Open Libraries.', 'Search for NeoPixel.', 'Press Add beside Adafruit NeoPixel.'], 'Talking to those chips takes very exact timing. Someone has worked it out already. Voltwren keeps the exact version, so your project still builds next year.', { go: { label: 'Open Libraries', tab: 'libraries' }, ok: (n) => n.p.meta.libs.some((x) => /neopixel/i.test(x)), libs: [NEOPIXEL] }),
          type('Bring the library in, and make a strip.'),
          type('Set one light to red, and show it.'),
          run('Which light comes on?', ['The first one', 'The second one', 'All of them'], 0, 'Number 0 is the first light. Computers start counting at 0.'),
          type('Light them all, with a loop that counts for you.'),
          run('How many lights come on?', ['7', '8', '9'], 1, 'i goes 0, 1, 2, 3, 4, 5, 6, 7. That is eight numbers.'),
          type('Move show() inside the loop, add a wait, and clear the strip at the end.'),
          run('What will it look like?', ['Red fills the strip, one light at a time', 'They all flash together', 'A rainbow'], 0, 'Showing each light as it is set makes it move. Most light effects are one small change like this.'),
          use('See the light show designer.', ['Open More, then Design a light show.', 'Paint a few squares and press Play a preview.'], 'It writes the code for you. Now you know what that code is doing. You don\'t need to put the show in this project.', { ok: (n) => n.tab === 'lights' }),
        ],
      };
    },
  },
  {
    id: 'build-own', title: '8. Write your own instructions', what: 'Give a job a name, then use it again and again.', teaches: 'Functions, more than one file',
    make: (b) => {
      const [r, g] = PINS[b].on as [string, string];
      return {
        parts: [led(b, 'red', 'Red light', r), led(b, 'green', 'Green light', g)],
        code: `
0|const int RED = ${r};
0|const int GREEN = ${g};
0|
1|void flash(int light) { ~ A new instruction called flash. The brackets say what it needs to know: which light.
1|  digitalWrite(light, HIGH);
1-4|  delay(200);
4|  delay(wait);
1|  digitalWrite(light, LOW);
1-4|  delay(200);
4|  delay(wait);
1|}
1|
0|void setup() {
0|  pinMode(RED, OUTPUT);
0|  pinMode(GREEN, OUTPUT);
0|}
0|
0|void loop() {
2-4|  flash(RED); ~ Runs the list above, with RED in place of "light".
4|  flash(RED, 100); ~ A quick flash.
3-4|  flash(GREEN);
4|  flash(GREEN, 600); ~ A slow one.
0|}
`.replace('1|void flash(int light) {', '1-4|void flash(int light) {').replace('1|  digitalWrite(light, HIGH);', '4|void flash(int light, int wait) { ~ Now it needs to know two things.\n1|  digitalWrite(light, HIGH);'),
        steps: [
          type('Write a new instruction above setup(). It flashes any light once.'),
          run('You haven\'t used it yet. What will happen?', ['The red light flashes', 'Both lights flash', 'Nothing'], 2, 'Nothing. You have taught the board a new word, but you haven\'t said it yet.'),
          type('Use it in loop().'),
          type('Use it again, for the other light.'),
          run('What will you see?', ['Red, green, red, green', 'Both at the same time', 'Only red'], 0, 'One line does five lines\' work. If the flash is wrong, you fix it in one place.'),
          type('Let it take two numbers: which light, and how long to wait.'),
          run('What changes?', ['Red is quick and green is slow', 'Both get faster', 'Green stops'], 0, 'The same instruction does both. digitalWrite() and delay() are instructions that someone else wrote in the same way.'),
          use('Know where more files go.', ['Look at the tabs above your code. "Add file" makes another one.', 'Put your own instructions in a file such as lights.h.', 'Write #include "lights.h" at the top of main.ino to use them.'], 'Long programs are easier to read in pieces. You don\'t need a second file until main.ino gets too long to follow.'),
        ],
      };
    },
  },
  {
    id: 'build-two', title: '9. Do two things at once', what: 'Blink one light while a button works another, with no waiting.', teaches: 'millis(), state',
    make: (b) => {
      const [l, m, k] = PINS[b].on as [string, string, string];
      return {
        parts: [led(b, 'red', 'Blinker', l), led(b, 'green', 'Button light', m), part('button', 'Button', { signal: k })],
        code: `
0|const int BLINKER = ${l};
0|const int LIGHT = ${m};
0|const int BUTTON = ${k};
2|unsigned long last = 0; ~ When the blinker last changed. "unsigned long" is a whole number with room for weeks of milliseconds.
2|bool on = false; ~ true or false: is the blinker on?
0|
0|void setup() {
0|  pinMode(BLINKER, OUTPUT);
0|  pinMode(LIGHT, OUTPUT);
0|  pinMode(BUTTON, INPUT_PULLUP);
0|}
0|
0|void loop() {
0-2|  digitalWrite(BLINKER, HIGH);
0-2|  delay(1000);
0-2|  digitalWrite(BLINKER, LOW);
0-2|  delay(1000);
2|  if (millis() - last >= 1000) { ~ millis() is a clock: thousandths of a second since the start. This asks "has a second gone by?".
2|    last = millis(); ~ Remembers this moment, ready for the next second.
2|    on = !on; ~ ! means "not", so true becomes false and false becomes true.
2|    digitalWrite(BLINKER, on);
2|  }
1|  digitalWrite(LIGHT, !digitalRead(BUTTON)); ~ The button reads 0 when it is pressed. ! turns that round, so the light comes on.
0|}
`,
        steps: [
          type('The blinker is done. Make the button work the other light, at the end of loop().'),
          run('You will tap the button quickly. Does the light follow it?', ['Yes, at once', 'Only now and then', 'Never'], 1, 'The board spends nearly all its time inside delay(), where it can\'t see the button.', 'Tap the button a few times, then hold it.'),
          type('Take out the four blinking lines. Use the clock instead. These two boxes go at the top, and the "if" goes in loop().'),
          run('Now tap the button while it blinks.', ['The blink stops while you press', 'Both work, and neither waits', 'The light is still slow'], 1, 'loop() now goes round thousands of times a second. Each time, it looks at the clock and the button, and never waits. Robots and games are built on this.', 'Tap the button as fast as you like.'),
        ],
      };
    },
  },
  {
    id: 'build-real', title: '10. Put it on a real board', what: 'Wire it, check it, upload it and listen to it. No board yet? Read it through and skip what needs one.', teaches: 'Wire it up, Check board, Upload, listening, live twin',
    make: (b) => {
      const d = PINS[b].read[0]!, l = PINS[b].fade[0]!;
      return {
        parts: [part('dial', 'Dial', { signal: d }), led(b, 'yellow', 'Light', l)],
        code: `
0|const int DIAL = ${d};
0|const int LIGHT = ${l};
0|
0|void setup() {
0|  Serial.begin(115200);
0|  pinMode(LIGHT, OUTPUT);
0|}
0|
0|void loop() {
0|  int turned = analogRead(DIAL);
1|  analogWrite(LIGHT, map(turned, 0, ${most(b)}, 0, 255)); ~ You can put one instruction inside another. map() works out the brightness, and analogWrite() uses it.
0|  Serial.print("dial:");
0|  Serial.println(turned);
0|  delay(50);
0|}
`,
        steps: [
          type('This is the dimmer from tutorial 5, with one line missing. Type it in.'),
          run('Always try it here before you wire it. What should the dial do?', ['Fade the light', 'Blink the light', 'Nothing'], 0, 'It works here. So if the real one doesn\'t, the fault is in the wires, not the code.', 'Turn the dial.'),
          use('Check your parts and pins.', ['Open Wiring. Read any warnings.', 'Look at Show the sums on the light, for the right resistor.'], 'Voltwren warns you about anything that could harm a part, before you have built it.', { go: { label: 'Open Wiring', tab: 'wiring' }, ok: (n) => n.tab === 'wiring' }),
          use('Build it, one wire at a time.', ['Unplug the board first.', 'Open Wire it up and follow each step.', 'Come back here when the last one is done.'], 'Wiring with the power off means a slip can\'t harm anything.', { board: true, go: { label: 'Open Wire it up', tab: 'along' } }),
          use('Check the board.', ['Plug in the USB cable.', 'Press Check board at the top.'], 'This tests the cable, the driver and the board, and tells you which one to fix. Many cables only charge.', { board: true }),
          use('Upload your program.', ['Press Upload.', 'Wait for "Uploaded".'], 'Now the program is inside the board. It runs without the computer, from any USB charger.', { board: true, ok: (n) => n.done.has('did-upload') }),
          use('Listen to it.', ['Watch the serial monitor while you turn the real dial.', 'If nothing comes, press Listen to the board.'], 'These numbers come from a real knob that your hand is turning.', { board: true, ok: (n) => n.listening }),
          use('Let the screen copy it.', ['On the Bench, open Live twin and press "Add it to my code".', 'Press Upload again, then turn the real dial.'], 'The dial on the screen moves with yours. If one of them doesn\'t, you know which side the fault is on.', { board: true, go: bench, ok: (n) => 'twin.h' in n.p.files }),
        ],
      };
    },
  },
  {
    id: 'build-keep', title: '11. Keep it, share it, find anything', what: 'Look after your work, and get around Voltwren quickly.', teaches: 'Notes, log, sharing, printing, backups, search, settings',
    make: (b) => {
      const l = PINS[b].on[0]!;
      return {
        parts: [led(b, 'blue', 'Light', l)],
        code: `
1|// A light that blinks twice, then rests. ~ Everything after // is a note for people. The board ignores it.
0|const int LIGHT = ${l};
0|
0|void setup() {
0|  pinMode(LIGHT, OUTPUT);
0|}
0|
0|void loop() {
2|  for (int i = 0; i < 2; i++) {
0|    digitalWrite(LIGHT, HIGH);
0|    delay(150);
0|    digitalWrite(LIGHT, LOW);
0|    delay(150);
2|  }
2|  delay(1000);
0|}
`,
        steps: [
          type('Start with a note that says what the program does. You will thank yourself next month.'),
          type('Put the blink inside a loop that runs twice, and add a rest. Press Alt+Shift+F to line the code up.'),
          run('What is the pattern?', ['Blink, blink, rest', 'Blink, rest, blink, rest', 'On all the time'], 0, 'The loop blinks twice, then the last delay() gives the rest. Change the 2 to make a code of your own.'),
          use('Write notes for other people.', ['Open Notes.', 'Write one line on what it does.'], 'Notes travel with the project when you share it.', { go: { label: 'Open Notes', tab: 'notes' }, ok: (n) => !!n.p.files['notes.txt']?.trim() }),
          use('Write in your invention log.', ['Open Log.', 'Write what you did today, and add it.'], 'The log is private. It has dates, and it shows if anyone changes an entry later. Use it for ideas you might want to protect.', { go: { label: 'Open Log', tab: 'log' }, ok: (n) => n.done.has('did-log') }),
          use('See how to share and print.', ['Open More at the top.', '"Share" makes one file with your code, wiring, parts and notes.', '"Print a build sheet" puts the wiring on paper for the workbench.'], 'Your log, photos and passwords never go in a shared file.'),
          use('Find anything with Ctrl+K.', ['Press Ctrl+K.', 'Type servo, backup or bigger text.', 'Press Escape to close it.'], 'If you forget where something is, this finds it.'),
          use('Set up backups and your settings.', ['Open Settings.', 'Set up backups once. After that, Voltwren makes them by itself.', 'Make the text, colours and spacing suit you.', 'Keep Wi-Fi passwords under Secrets, not in your code.'], 'If your computer breaks, one button brings every project back.', { go: { label: 'Open Settings', page: 'settings' } }),
          use('Pick what to build next.', ['Ready-made projects has eight to change.', 'Fix the Bug has puzzles.', 'The Parts drawer shows what you can build with what you own.', 'ESP32 boards can also talk to each other, and take uploads over Wi-Fi: look in More.'], 'You have now used every main part of Voltwren.', { go: { label: 'Open Ready-made projects', page: 'samples' } }),
        ],
      };
    },
  },
];
export const tutorialById = (id: string | null | undefined) => COURSE.find((t) => t.id === id);

// ---- the program at each step

export interface Row { text: string; why: string; fresh: boolean }
/** The program once typing step `n` is done. Step 0 is what the person starts with. */
export function programAt(code: string, n: number): Row[] {
  return code.replace(/^\n/, '').replace(/\n$/, '').split('\n').flatMap((l) => {
    const m = /^(\d+)(?:-(\d+))?\|(.*)$/.exec(l);
    if (!m) throw new Error(`No step number: ${l}`);
    const from = Number(m[1]), to = m[2] ? Number(m[2]) : Infinity;
    if (n < from || n >= to) return [];
    const [text, why = ''] = m[3]!.split(' ~ ');
    return [{ text: text!.trimEnd(), why: why.trim(), fresh: n > 0 && from === n }];
  });
}
export const textAt = (code: string, n: number) => `${programAt(code, n).map((r) => r.text).join('\n')}\n`;
/** How many typing steps come before step `at`, counting that one too if it is one. */
export const typedBy = (steps: CourseStep[], at: number) => steps.slice(0, at + 1).filter((s) => s.do === 'type').length;

export function courseProject(t: Tutorial, name: string, board: Board): Omit<Project, 'slug'> {
  const made = t.make(board);
  const meta: Meta = { name, board, lang: 'cpp', libs: [], maybePatent: false, lesson: t.id };
  return { meta, wiring: { parts: structuredClone(made.parts ?? []) }, files: { 'main.ino': textAt(made.code, 0) } };
}

// ---- checking what was typed

interface Token { text: string; line: number }
/** The program in pieces. Spaces, blank lines and notes don't count. */
function pieces(code: string): Token[] {
  const out: Token[] = [];
  let line = 1;
  for (const [x] of code.matchAll(/\n|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|[A-Za-z_]\w*|\d[\w.]*|==|!=|<=|>=|&&|\|\||\+\+|--|\S/g)) {
    if (x === '\n') { line++; continue; }
    if (!x.startsWith('//') && !x.startsWith('/*')) out.push({ text: x, line });
    line += x.split('\n').length - 1;
  }
  return out;
}
export interface Slip { line: number; say: string }
/** The first place where the code isn't what the step asks for, or null when it matches. */
export function firstSlip(code: string, want: Row[]): Slip | null {
  const have = pieces(code), need = pieces(want.map((r) => r.text).join('\n'));
  let i = 0;
  while (i < have.length && i < need.length && have[i]!.text === need[i]!.text) i++;
  if (i === have.length && i === need.length) {
    // A note doesn't change the program, so look for it by itself.
    const note = want.find((r) => r.fresh && r.text.trim().startsWith('//'));
    if (note && !/\/\/\s*\S/.test(code)) return { line: 1, say: 'The note isn\'t there yet. It starts with //. You can use your own words after that.' };
    return null;
  }
  const h = have[i], n = need[i], before = have[i - 1], row = n && want[n.line - 1], at = h?.line ?? before?.line ?? 1;
  if (!n) return { line: at, say: `There is something extra here: ${h!.text}. Take it out, or look for a } that is there twice.` };
  const starts = need[i - 1]?.line !== n.line;
  if (h && h.text.toLowerCase() === n.text.toLowerCase()) return { line: at, say: `You typed ${h.text}. It has to be ${n.text}. Capital letters matter.` };
  if (n.text === ';') return { line: before?.line ?? at, say: 'This line needs a semicolon ; at the end.' };
  if (starts && row?.fresh) return { line: at, say: `This line isn't there yet, or it is in a different place: ${row.text.trim()}` };
  if (!h) return { line: at, say: n.text === '}' ? 'A closing } is missing at the end.' : `The program stops too soon. Next comes: ${n.text}` };
  if (/^["']/.test(n.text) && /^["']/.test(h.text)) return { line: at, say: `The part in quotes should be ${n.text}. It has to match exactly for now.` };
  if (/^[(){}]$/.test(n.text)) return { line: before?.line ?? at, say: `A ${n.text} is missing here, before ${h.text}.` };
  // Something from an earlier step that should have gone.
  if (need.slice(i).every((x) => x.text !== h.text) || starts) return { line: at, say: `Voltwren expected ${n.text} here, and found ${h.text}.${starts ? ' If this line is an old one, take it out.' : ''}` };
  return { line: at, say: `Voltwren expected ${n.text} here, and found ${h.text}.` };
}

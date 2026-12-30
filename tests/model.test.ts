import { describe, expect, it } from 'vitest';
import { COMMANDS } from '../src/content/commands';
import { P } from '../src/content/learn';
import { batteryHours, check, shoppingList } from '../src/model/checks';
import { findPins, strip } from '../src/model/code';
import { cppProblems, pythonProblem } from '../src/model/errors';
import { compare, parseReadings, Readings } from '../src/model/readings';
import type { Board, Lang, Part } from '../src/model/types';
import { readHex } from '../src/sim/uno';

const make = (board: Board, lang: Lang, code: string, parts: Part[] = []) => ({
  meta: { name: 'x', board, lang, libs: [], maybePatent: false, lesson: null },
  files: { [lang === 'cpp' ? 'main.ino' : 'main.py']: code },
  wiring: { parts },
});
const says = (p: ReturnType<typeof make>, level: string) => check(p).filter((w) => w.level === level).map((w) => w.text).join('\n');

describe('reading code', () => {
  it('follows names and skips comments and text', () => {
    const code = 'const int LED = 7, BTN = 2; // digitalWrite(9, HIGH)\n#define DIAL A3\nvoid setup(){ pinMode(LED, OUTPUT); Serial.print("digitalWrite(5"); }\nvoid loop(){ analogRead(DIAL); digitalRead(BTN); }';
    expect(findPins(make('uno', 'cpp', code)).map((p) => p.pin).sort()).toEqual(['2', '7', 'A3']);
    const py = 'from machine import Pin, ADC\nLED = 5\nled = Pin(LED, Pin.OUT) # Pin(9)\nd = ADC(Pin(34))\n';
    expect(findPins(make('esp32', 'python', py)).map((p) => [p.pin, p.how])).toEqual([['5', 'out'], ['34', 'analog']]);
  });
  it('keeps line numbers', () => expect(strip('/* a\nb */ x\n"q\\"r" y', 'cpp').split('\n').length).toBe(3));
});

describe('wiring checks', () => {
  it('stops 5 V going into an ESP32 pin', () => {
    const five = P('d', 'distance', 'Distance', { trig: '26', echo: '27' }, { power: '5' });
    expect(says(make('esp32', 'cpp', '', [five]), 'danger')).toMatch(/sends 5 V into pin 27/);
    expect(says(make('esp32', 'cpp', '', [{ ...five, options: { power: '3.3' } }]), 'danger')).toBe('');
    expect(says(make('uno', 'cpp', '', [P('d', 'distance', 'D', { trig: '9', echo: '10' }, { power: '5' })]), 'danger')).toBe('');
  });
  it('compares the list with the code', () => {
    const t = says(make('uno', 'cpp', 'void setup(){pinMode(8,OUTPUT);}', [P('l', 'led', 'Lamp', '7')]), 'fix');
    expect(t).toMatch(/uses pin 8/);
    expect(t).toMatch(/Lamp is on pin 7, but your code never uses/);
  });
  it('finds pins that can\'t do the job', () => {
    expect(says(make('uno', 'cpp', 'void loop(){analogWrite(7,1);}', [P('l', 'led', 'L', '7')]), 'fix')).toMatch(/can't fade/);
    expect(says(make('esp32', 'cpp', '', [P('l', 'led', 'L', '34')]), 'fix')).toMatch(/only listen/);
    expect(says(make('esp32', 'python', 'import network\nfrom machine import ADC,Pin\nADC(Pin(26))', [P('l', 'light', 'L', '26')]), 'fix')).toMatch(/Wi-Fi/);
    expect(says(make('uno', 'cpp', 'void loop(){pinMode(2,INPUT);digitalRead(2);}', [P('b', 'button', 'B', '2')]), 'fix')).toMatch(/INPUT_PULLUP/);
    expect(says(make('esp32', 'cpp', 'void loop(){digitalWrite(6,1);}'), 'danger')).toMatch(/memory/);
    expect(says(make('uno', 'cpp', '', [P('a', 'led', 'A', '5'), P('b', 'led', 'B', '5')]), 'fix')).toMatch(/both use pin 5/);
  });
  it('counts parts and battery life', () => {
    const p = make('uno', 'cpp', '', [P('a', 'led', 'A', '5'), P('b', 'led', 'B', '6')]);
    expect(shoppingList(p).find((l) => l.name === 'LED light')!.count).toBe(2);
    expect(batteryHours(p, 700, 1)).toEqual({ milliamps: 70, hours: 8 });
  });
});

describe('errors in plain English', () => {
  const src = { 'main.ino': 'void setup() {\n  delay(5)\n  // note\n  delay(6);\n}\n' };
  it('blames the line that needs the semicolon', () => {
    const [p] = cppProblems("C:\\Users\\A B\\x\\src\\main.ino:4:3: error: expected ';' before 'delay'", src);
    expect(p).toMatchObject({ line: 2, say: "You're missing a semicolon ( ; ) at the end of line 2." });
  });
  it('explains the common ones', () => {
    const e = (m: string) => cppProblems(`src/main.ino:4:3: error: ${m}`, src)[0]!.say;
    expect(e("'digitalwrite' was not declared in this scope; did you mean 'digitalWrite'?")).toMatch(/Did you mean "digitalWrite"/);
    expect(cppProblems('src/main.ino:1:10: fatal error: Servo.h: No such file or directory', src)[0]!.say).toMatch(/Libraries tab/);
    expect(cppProblems("main.cpp:(.text+0x1): undefined reference to `loop'", src)[0]!.say).toMatch(/loop\(\) function/);
    expect(cppProblems('lib/Foo/Foo.cpp:9:1: error: something odd', src)[0]!.say).toMatch(/library has a problem/);
  });
  it('explains Python', () => {
    const t = (m: string, line = 3) => pythonProblem(`Traceback (most recent call last):\n  File "<stdin>", line ${line}, in <module>\n${m}`)!;
    expect(t("NameError: name 'lihgt' isn't defined")).toMatchObject({ line: 3, file: 'main.py' });
    expect(t("TypeError: unsupported types for __add__: 'str', 'int'").say).toMatch(/text with a whole number/);
    expect(pythonProblem('all fine')).toBeNull();
  });
});

describe('readings', () => {
  it('reads only name:number lines', () => {
    expect(parseReadings('temp:21.5,dial: -3')).toEqual({ temp: 21.5, dial: -3 });
    for (const bad of ['Get ready...', 'temp:', 'a:1,b', 'http://x', '__proto__']) expect(parseReadings(bad)).toBeNull();
  });
  it('saves, loads and compares', () => {
    const a = new Readings();
    a.add(5, 'x:1');
    a.add(6, 'x:2,y:9');
    const b = Readings.fromCsv(a.csv());
    expect([b.names, b.data]).toEqual([['x', 'y'], [[5, 6], [1, 2], [null, 9]]]);
    const c = compare(a, b);
    expect(c.names).toEqual(['x (1)', 'y (1)', 'x (2)', 'y (2)']);
    expect(c.data[0]).toEqual([0, 1]);
  });
});

it('refuses a damaged program file', () => {
  expect(() => readHex(':10000000FF')).toThrow();
  expect(() => readHex('hello')).toThrow();
  expect(readHex(':020000000C94\n'.replace('\n', '') + '5E\n:00000001FF\n')[0]).toBe(0x940c);
});
it('explains each command once', () => {
  const keys = COMMANDS.map((c) => c.lang + c.name);
  expect(new Set(keys).size).toBe(keys.length);
});

import { describe, expect, it } from 'vitest';
import { COMMANDS } from '../src/content/commands';
import { P } from '../src/content/learn';
import { batteryHours, check, shoppingList } from '../src/model/checks';
import { BOARDS, BOARD_LIST, pinNumber } from '../src/model/boards';
import { findPins, serialSpeed, strip } from '../src/model/code';
import { cppProblems, pythonProblem } from '../src/model/errors';
import { compare, parseReadings, Readings } from '../src/model/readings';
import type { Board, Lang, Part } from '../src/model/types';
import { Motion, Oled } from '../src/sim/devices';
import { readHex } from '../src/sim/uno';
import { ownLight, standInPins, toInputs } from '../src/sim/world';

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
  it('follows pins kept in a list', () => {
    const cpp = 'const int LEDS[] = {5, 6, 7};\nconst int COUNT = 3;\nvoid setup() { for (int i = 0; i < COUNT; i++) { pinMode(LEDS[i], OUTPUT); } }\nvoid loop() { digitalWrite(LEDS[1], HIGH); }';
    expect([...new Set(findPins(make('uno', 'cpp', cpp)).map((p) => p.pin))].sort()).toEqual(['5', '6', '7']);
    expect(check(make('uno', 'cpp', cpp, ['5', '6', '7'].map((n) => P(`l${n}`, 'led', `Light ${n}`, n))))).toEqual([]);
    const count = 'void setup() { for (int pin = 2; pin <= 4; pin++) pinMode(pin, OUTPUT); }';
    expect(findPins(make('uno', 'cpp', count)).map((p) => p.pin)).toEqual(['2', '3', '4']);
    const py = 'from machine import Pin\nPINS = [18, 19]\nlights = [Pin(n, Pin.OUT) for n in PINS]\n';
    expect(findPins(make('esp32', 'python', py)).map((p) => p.pin)).toEqual(['18', '19']);
  });
  it('follows a name to another name, and either side of a choice', () => {
    const xiao = 'const int BUTTON = D1;\nconst int OK = D2, BAD = D3;\nbool failed = false;\nint first = 0;\nvoid setup() { pinMode(BUTTON, INPUT_PULLUP); for (int p : { OK, BAD }) pinMode(p, OUTPUT); }\nvoid loop() { digitalWrite(failed ? BAD : OK, HIGH); digitalWrite(first ? BAD : OK, LOW); }';
    expect([...new Set(findPins(make('xiao', 'cpp', xiao)).map((p) => p.pin))].sort()).toEqual(['D1', 'D2', 'D3']);
    const two = 'Adafruit_NeoPixel a(12, D0, NEO_GRB + NEO_KHZ800), b(12, D6, NEO_GRB + NEO_KHZ800);';
    expect(findPins(make('xiao', 'cpp', two)).map((p) => p.pin).filter((p) => p[0] === 'D')).toEqual(expect.arrayContaining(['D0', 'D6']));
  });
  it('sees a pin handed to a library', () => {
    const code = '#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel strip(8, 6, NEO_GRB);\nvoid setup() { strip.begin(); }';
    expect(says(make('uno', 'cpp', code, [P('s', 'strip', 'Strip', '6')]), 'fix')).toBe('');
    expect(says(make('uno', 'cpp', code, [P('s', 'strip', 'Strip', '7')]), 'fix')).toMatch(/never uses/);
  });
  it('finds the serial speed', () => {
    const at = (c: string) => serialSpeed(make('uno', 'cpp', c));
    expect(at('void setup(){ Serial.begin(9600); }')).toBe(9600);
    expect(at('const long BAUD = 57600;\nvoid setup(){ Serial.begin(BAUD); }')).toBe(57600);
    expect(at('#define SPEED 19200\nvoid setup(){ Serial.begin(SPEED); }')).toBe(19200);
    expect(at('// Serial.begin(9600)\nvoid setup(){}')).toBe(115200);
    expect(serialSpeed(make('esp32', 'python', ''))).toBe(115200);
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

describe('boards', () => {
  it('agree with themselves', () => {
    for (const b of BOARD_LIST) {
      const i = BOARDS[b], ids = i.pins.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of [i.i2c.sda, i.i2c.scl, ...Object.values(i.names)]) expect(ids, `${b} ${id}`).toContain(id);
      for (const id of [...i.left, ...i.right]) expect(['3V3', '5V', 'GND', 'VIN', ...ids], `${b} ${id}`).toContain(id);
    }
  });
  it('use the names printed on a XIAO', () => {
    const code = 'void setup(){ pinMode(D10, OUTPUT); pinMode(A0, INPUT); }';
    expect(findPins(make('xiao', 'cpp', code)).map((p) => p.pin)).toEqual(['D10', 'D0']);
    expect(pinNumber('xiao', 'D10')).toBe(9);
    expect(check(make('xiao', 'cpp', 'void setup(){ pinMode(6, OUTPUT); }', [P('l', 'led', 'L', 'D6')])).map((w) => w.text).join()).toMatch(/D5/);
  });
  it('get stand-in pins that can do the same job', () => {
    expect(standInPins('uno', [])).toBeNull();
    for (const b of ['xiao', 'c3'] as const) {
      const dial = BOARDS[b].pins.filter((p) => p.analog).slice(0, 4).map((p) => P(p.id, 'dial', p.id, p.id));
      const m = standInPins(b, dial)!, to = Object.values(m);
      expect(new Set(to).size).toBe(to.length);
      expect(to).not.toContain(undefined);
      for (const d of dial) expect(m[pinNumber(b, d.pins.signal!)]).toBeGreaterThan(31);
      expect(m[BOARDS[b].led.n]).toBe(2);
      for (const [n, t] of Object.entries(m)) if (!dial.some((d) => pinNumber(b, d.pins.signal!) === Number(n))) expect(t).toBeLessThan(28);
    }
    expect(ownLight('xiao', { 21: { level: 0, freq: 0, duty: 0 } })).toBe(1);
    expect(ownLight('uno', { 13: { level: 0, freq: 0, duty: 0 } })).toBe(0);
  });
});

describe('pretend devices', () => {
  it('draws on the OLED the right way up', () => {
    const o = new Oled(), order = (...b: number[]) => { o.start(); [0, ...b].forEach((x) => o.write(x)); };
    expect(o.dotsNow()).toBeNull();
    order(0x20, 0, 0xa1, 0xc8, 0xaf, 0x21, 0, 127, 0x22, 0, 7);
    o.start();
    o.write(0x40);
    o.write(0x03);
    const d = o.dotsNow()!;
    expect([d[0], d[128], d[256], d[1]]).toEqual([1, 1, 0, 0]);
    expect(o.dotsNow()).toBe(d);
  });
  it('feels tilt in the range the program picked', () => {
    const m = new Motion(), read = (reg: number) => { m.start(); m.write(reg); const v = (m.read() << 8) | m.read(); return v > 32767 ? v - 65536 : v; };
    expect(read(0x3f)).toBe(16384);
    m.set({ forward: 0, side: 90, turn: 100 });
    expect([read(0x3d), read(0x3f), read(0x47)]).toEqual([16384, 0, 13100]);
    m.start(); m.write(0x1c); m.write(0x10);
    expect(read(0x3d)).toBe(4096);
    m.start(); m.write(0x6b); m.write(0x80);
    expect(read(0x3d)).toBe(16384);
  });
  it('needs its wires on the I2C pins', () => {
    const o = (sda: string) => toInputs([P('o', 'oled', 'O', { sda, scl: 'A5' })], {}, 'uno').oled;
    expect([o('A4'), o('2')]).toEqual([true, false]);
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

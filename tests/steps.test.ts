import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LESSONS, lessonFiles } from '../src/content';
import { plainCode } from '../src/content/types';
import { pythonStops, readStop, realLines, takeStops, withStops, type At } from '../src/model/steps';
import { MEMORY_BYTES, pauseProgram } from '../src/sim/memory';
import { preparePython, type Loader } from '../src/sim/python';
import { Wires } from '../src/sim/devices';
import { Uno } from '../src/sim/uno';
import { compile } from './avr';

const { loadMicroPython } = (await import(resolve('node_modules/@micropython/micropython-webassembly-pyscript/micropython.mjs'))) as { loadMicroPython: Loader };
const boardPy = readFileSync('src/sim/board.py', 'utf8');
const TRICKY = `// a "stop" in here { must not matter
#include <Arduino.h>
#define TWICE(x) do { x; x; } while (0)
enum class Mood : byte { HAPPY, SAD };
struct Spot { int x = 1; int y; int sum() const { int s = x + y; return s; } };
int count = 0, big[3] = {1, 2, 3};
const char NAME[] = "a;b{c}";
volatile bool rang = false;
float warm = 21.5;
String words = "hi";
Spot spot = {4, 5};
constexpr int twice(int n) { return n * 2; }
static_assert(twice(2) == 4, "maths");
void ring() { rang = true; }
int add(int a, int b = 2) {
  if (a > 100) return a; else if (a < 0) return b;
  return a + b;
}
void setup() {
  Serial.begin(115200);
  attachInterrupt(digitalPinToInterrupt(2), ring, FALLING);
  int total = 0;
  for (int i = 0; i < 3; i++) {
    total += big[i];
  }
  for (int n : big) total += n;
  do {
    total--;
  } while (total > 10);
  switch (total) {
    case 10: { total = 11; break; }
    case 1:
      total = 5;
      break;
    default:
      total = 0;
  }
  auto twiceIt = [](int v) { int w = v * 2; return w; };
  char letter = 'x';
  TWICE(count++);
  Serial.println(add(total) + twiceIt(3) + spot.sum() + (int)Mood::SAD);
  Serial.println(letter);
}
void loop() {
  while (rang) {
    rang = false;
  }
  count++;
  delay(1);
}
`;

/** Steps through a compiled program, and gives each stop. */
function step(hex: string, order: { names: string[]; order: string[] }, most: number) {
  const uno = new Uno(hex), stops: At[] = [], said: number[] = [];
  uno.onSerial = (b) => said.push(b);
  uno.onStop = (raw) => stops.push(readStop(raw, order)!);
  uno.pause(true);
  for (let i = 0; i < most; i++) {
    const had = stops.length;
    for (let t = 0; t < 200 && stops.length === had; t++) uno.run(50);
    if (stops.length === had) break;
    uno.pause(true);
  }
  return { stops, uno, said: () => String.fromCharCode(...said) };
}

/** The program that tests/ui-tools.mjs steps through and burns an LED with. */
const FOR_SCREENS = `const int LIGHT = 9;
int count = 0;

void setup() {
  pinMode(LIGHT, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  count = count + 1;
  digitalWrite(LIGHT, HIGH);
  Serial.println(count);
  delay(200);
}
`;

describe('pause and step', () => {
  it('makes the program for the screen tests', async () => {
    mkdirSync('/tmp/voltwren-hex', { recursive: true });
    writeFileSync('/tmp/voltwren-hex/step.ino', FOR_SCREENS);
    for (const [name, files] of [['step', withStops({ 'main.ino': FOR_SCREENS })!.files], ['step-plain', { 'main.ino': FOR_SCREENS }]] as const) {
      const b = await compile(`screens-${name}`, files);
      if ('errors' in b) throw new Error(b.errors);
      writeFileSync(`/tmp/voltwren-hex/${name}.hex`, b.hex);
    }
  }, 60_000);

  it('stops at each line of awkward C++, and shows the values', async () => {
    const made = withStops({ 'main.ino': TRICKY })!;
    const plain = await compile('steps-plain', { 'main.ino': TRICKY }), b = await compile('steps', made.files);
    if ('errors' in b || 'errors' in plain) throw new Error(JSON.stringify(b));
    const { stops, uno, said } = step(b.hex, made, 60);
    const at = (text: string) => stops.find((s) => TRICKY.split('\n')[s.line - 1]!.includes(text))!;
    expect(stops[0]!.line).toBe(TRICKY.split('\n').findIndex((l) => l.includes('Serial.begin')) + 1);
    expect(Object.fromEntries(at('TWICE(count++)').values)).toMatchObject({ total: '11', letter: "'x'", count: '0', big: '1, 2, 3', rang: 'false', warm: '21.5', words: '"hi"' });
    expect(Object.fromEntries(at('return a + b').values)).toMatchObject({ a: '11', b: '2' });
    expect(stops.some((s) => TRICKY.split('\n')[s.line - 1]!.includes('rang = true'))).toBe(false);
    uno.pause(false);
    const had = stops.length;
    uno.run(50);
    expect(stops.length).toBe(had);
    const real = new Uno(plain.hex), out: number[] = [];
    real.onSerial = (x) => out.push(x);
    real.run(100);
    expect(said()).toBe(String.fromCharCode(...out));
  }, 60_000);

  it.each(LESSONS.filter((l) => l.lang === 'cpp' && l.set !== 'bug').map((l) => [l.id, l] as const))('works on %s', async (_id, l) => {
    const files = lessonFiles(l, plainCode(l.code)), made = withStops(files)!;
    const b = await compile(`steps-${l.id}`, made.files);
    if ('errors' in b) throw new Error(b.errors);
    const { stops } = step(b.hex, made, 6);
    expect(stops.length).toBe(6);
    const lines = files['main.ino']!.split('\n');
    for (const s of stops) expect(lines[s.line - 1], `${s.line}`).toMatch(/\w/);
  }, 60_000);

  it('takes stops out of what an ESP32 prints, even in pieces', () => {
    const a = takeStops('Hi \x0100000005,00i0000');
    expect(a).toMatchObject({ text: 'Hi ', stops: [] });
    const b = takeStops(a.rest + '000a\x02there');
    expect(b).toMatchObject({ text: 'there', rest: '' });
    expect(readStop(b.stops[0]!, { names: ['x'], order: ['main.ino'] })).toEqual({ file: 'main.ino', line: 5, values: [['x', '10']] });
    expect(readStop('junk', { names: [], order: [] })).toBeNull();
  });

  it('steps through Python, and keeps the real line numbers', async () => {
    const code = `"""A note
over lines"""
import sys
LIST = [1,
        2]
text = '''x
y = 1'''
def add(a, b=2):
    "adds"
    total = a + b
    if total > 100:
        extra = 1
    elif total > 3:
        extra = 2
    else:
        extra = 3
    return total + extra
class Thing:
    size = 3
    @property
    def big(self):
        return self.size > 2
n = 0
while n < 2:
    n += 1
    print(add(n, \\
      3))
t = Thing().big
nope
`;
    const made = pythonStops(code), stops: [number, string][] = [], out: string[] = [];
    const mem = new Int32Array(new SharedArrayBuffer(MEMORY_BYTES));
    pauseProgram(mem, true);
    const run = await preparePython({ load: loadMicroPython, boardPy, files: { 'main.py': made.code }, out: (l) => out.push(l) }, mem, { now: () => 0, sleep: () => {}, wait: () => {} }, new Wires(), { pin() {}, strip() {}, stop: (l, v) => stops.push([l, v]) });
    const error = realLines(run()!, made.lines);
    expect(error).toMatch(/line 29.*\n.*NameError/s);
    expect(out).toEqual(['6', '7']);
    const seen = (l: number, k = 0) => Object.fromEntries(stops.filter((s) => s[0] === l)[k]![1].split('\x1e').map((x) => x.split('\x1f')));
    expect(seen(17)).toMatchObject({ a: '1', b: '3', total: '4', extra: '2', n: '1', LIST: '[1, 2]' });
    expect(seen(11).extra).toBeUndefined();
    expect(stops.map((s) => s[0]).slice(0, 4)).toEqual([1, 3, 4, 6]);
  });

  it.each(LESSONS.filter((l) => l.lang === 'python' && l.set !== 'bug').map((l) => [l.id, l] as const))('keeps %s readable', async (_id, l) => {
    const made = pythonStops(plainCode(l.code));
    const mp = await loadMicroPython({});
    (mp as unknown as { globals: { set(k: string, v: string): void } }).globals.set('src', made.code);
    mp.runPython('compile(src, "main.py", "exec")');
  });
});

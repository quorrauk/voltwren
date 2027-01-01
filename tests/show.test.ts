import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addShow, ownStrip } from '../src/content/lightshow';
import { BOARD_LIST } from '../src/model/boards';
import { check } from '../src/model/checks';
import { lightsAt, MOST_LIGHTS, moveAlong, openShow, PRESETS, resize, showCpp, showLength, showPython, wheel, type Show } from '../src/model/show';
import type { Project } from '../src/model/types';
import { MEMORY_BYTES } from '../src/sim/memory';
import { preparePython, type Loader } from '../src/sim/python';
import { Wires } from '../src/sim/devices';
import { NO_INPUTS } from '../src/sim/types';
import { Uno } from '../src/sim/uno';
import { compile } from './avr';

const base = (lang: 'cpp' | 'python'): Project => ({ slug: 'x', meta: { name: 'x', board: lang === 'cpp' ? 'uno' : 'esp32', lang, libs: [], maybePatent: false, lesson: null }, wiring: { parts: [] },
  files: lang === 'cpp' ? { 'main.ino': 'void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n}\n' } : { 'main.py': 'import time\nwhile True:  # for ever\n    time.sleep_ms(5)\n' } });
const show = (steps: Show['steps'], bright = 100, pin = '6'): Show => ({ pin, bright, steps });
const JUMPS = show([{ ms: 100, fade: false, lights: ['ff0000', '000000', '00ff00'] }, { ms: 100, fade: true, lights: ['0000ff', 'ffffff', '000000'] }]);
const rgb = (l: string[]) => l.flatMap((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));

describe('light shows', () => {
  it('keeps the design in the code', () => {
    for (const text of [showCpp(JUMPS), showPython(JUMPS)]) expect(openShow(text)).toEqual(JUMPS);
    expect(openShow('nothing here')).toBeNull();
    expect(openShow(showCpp(JUMPS).replace('"6"', '"6; evil()"'))).toBeNull();
    expect(openShow(showCpp(JUMPS).replace('"ff0000"', '"red"'))).toBeNull();
  });
  it('works out colours', () => {
    expect([wheel(0), wheel(1 / 3), wheel(2 / 3)]).toEqual(['ff0000', '00ff00', '0000ff']);
    expect(lightsAt(JUMPS, 50)).toEqual(JUMPS.steps[0]!.lights);
    expect(lightsAt(JUMPS, 150)).toEqual(['800080', '808080', '008000']);
    expect(moveAlong(['a', 'b', 'c'], 1)).toEqual(['c', 'a', 'b']);
    expect(resize(JUMPS, 2).steps[1]!.lights).toEqual(['0000ff', 'ffffff']);
    for (const p of PRESETS) for (const n of [1, 8, MOST_LIGHTS]) expect(openShow(showCpp(show(p.make(n, 'ff8000')))), `${p.name} ${n}`).not.toBeNull();
  });
  it('puts itself into a project once', () => {
    for (const lang of ['cpp', 'python'] as const) {
      const a = { slug: 'x', ...addShow(base(lang), { ...JUMPS, pin: '5' })! }, b = addShow(a, { ...JUMPS, pin: '5' })!;
      expect(b.files).toEqual(a.files);
      expect(b.wiring.parts).toHaveLength(1);
      expect(check(a).filter((w) => w.level !== 'care').map((w) => w.text), lang).toEqual([]);
    }
    expect(addShow({ ...base('cpp'), files: { 'main.ino': 'int x;' } }, JUMPS)).toBeNull();
    expect(ownStrip({ 'main.ino': 'Adafruit_NeoPixel strip(8, 6);' })).toBe(true);
    expect(ownStrip(base('cpp').files)).toBe(false);
    expect(BOARD_LIST.length).toBe(5);
  });

  it('plays on the Uno the way the preview does', async () => {
    for (const [name, s] of [['jumps', JUMPS], ['big', show(PRESETS[0]!.make(MOST_LIGHTS, 'ff0000'))]] as const) {
      const p = addShow(base('cpp'), s)!;
      const b = await compile(`show-${name}`, p.files);
      if ('errors' in b) throw new Error(b.errors);
      const uno = new Uno(b.hex), n = s.steps[0]!.lights.length;
      uno.set({ ...NO_INPUTS, strips: [{ pin: 6, lights: n }] });
      let close = 0, all = 0;
      const whole = Math.min(2000, showLength(s) * 3);
      for (let ms = 0; ms < whole; ms += 10) {
        uno.run(10);
        const now = uno.shown().strips[6];
        if (!now || ms < 60) continue;
        all++;
        // The program can be a little behind. It draws every 20 ms, and a real Uno's clock also stops while it sends colours.
        const near = Array.from({ length: 8 + uno.ms / 100 }, (_, i) => i * 10).some((late) => rgb(lightsAt(s, Math.max(0, uno.ms - late))).every((v, i) => Math.abs(v - now[i]!) <= 14));
        if (near) close++;
      }
      expect(all).toBeGreaterThan(40);
      expect(close / all, name).toBeGreaterThan(0.9);
    }
  }, 60_000);
  it('plays in MicroPython', async () => {
    const { loadMicroPython } = (await import(resolve('node_modules/@micropython/micropython-webassembly-pyscript/micropython.mjs'))) as { loadMicroPython: Loader };
    const p = addShow(base('python'), { ...JUMPS, pin: '5' })!;
    const sent: string[] = [];
    let now = 0;
    const mem = new Int32Array(new SharedArrayBuffer(MEMORY_BYTES));
    const files = { ...p.files, 'main.py': p.files['main.py']!.replace('while True:', 'for _ in range(60):') };
    const run = await preparePython({ load: loadMicroPython, boardPy: readFileSync('src/sim/board.py', 'utf8'), files, out: () => {} }, mem, { now: () => now, sleep: (ms) => void (now += ms), wait: () => {} }, new Wires(), { pin() {}, strip: (_n: number, bytes: Uint8Array) => void sent.push([...bytes].map((x) => x.toString(16).padStart(2, '0')).join('')), stop() {} } as never);
    expect(run()).toBeNull();
    expect(sent.length).toBeGreaterThan(5);
    expect(sent).toContain('00ff00000000ff0000');
  });
});

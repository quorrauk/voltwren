// The ten helpers of 0.4.0: doctor, rewind, live twin, current and ready-made projects.
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LESSONS, lessonProject } from '../src/content';
import { READY, readyProject } from '../src/content/ready';
import { starterProject, STARTERS } from '../src/content/starters';
import { addTwin, hasTwin, readTwin, takeTwin, twinHeader } from '../src/content/twin';
import { BOARD_LIST } from '../src/model/boards';
import { check } from '../src/model/checks';
import { looks, traps } from '../src/model/doctor';
import { flows, pulseTime } from '../src/model/flow';
import { changes, Tape, type Frame } from '../src/model/tape';
import type { Project } from '../src/model/types';
import { Uno } from '../src/sim/uno';
import { startValue, toInputs, type Bench } from '../src/sim/world';
import { compile } from './avr';

const code = (text: string) => traps({ files: { 'main.ino': text }, meta: { lang: 'cpp', board: 'uno' } as Project['meta'] });
const NONE = { strips: {}, oled: null, display: null, tft: null } as unknown as Frame['shown'];

describe('mistakes the compiler lets through', () => {
  it('finds each one, on its line', () => {
    const found = code('void setup() {\n  Serial.println("hi");\n}\nvoid loop() {\n  int x = 0;\n  if (x = 3) {\n  }\n  if (x == 3);\n  {\n  }\n  digitalWrite(8, HIGH);\n  digitalWrite(8, LOW);\n}\n');
    expect(found.map((f) => f.line).sort((a, b) => a - b)).toEqual([2, 6, 8, 11, 11]);
    expect(found.map((f) => f.say).join()).toMatch(/Serial\.begin/);
  });
  it('says nothing about good code', () => {
    expect(code('void setup() {\n  Serial.begin(9600);\n  while (!Serial);\n  pinMode(8, OUTPUT);\n}\nvoid loop() {\n  for (int i = 0; i < 3; i++) { if (i >= 2 && i != 7) digitalWrite(8, HIGH); }\n  // if (x = 3);\n  while (digitalRead(3) == LOW);\n  digitalWrite(8, LOW);\n  Serial.println("if (a = b);");\n}\n')).toEqual([]);
    const all = [...READY.flatMap((r) => BOARD_LIST.map((b) => readyProject(r, b))), ...STARTERS.map((s) => starterProject(s, 'uno'))];
    for (const p of all) expect(traps(p), p.meta.name).toEqual([]);
    for (const l of LESSONS) if (l.set === 'sample' && l.lang === 'cpp') expect(traps(lessonProject(l)), l.id).toEqual([]);
  });
  it('has something to look at for every wired project', () => {
    for (const r of READY) expect(looks(readyProject(r, 'xiao') as Project).length).toBeGreaterThan(2);
  });
});

describe('ready-made projects', () => {
  it.each(READY.map((r) => [r.id, r] as const))('%s is wired right on every board', (_id, r) => {
    for (const b of BOARD_LIST) expect(check(readyProject(r, b) as Project).filter((w) => w.level !== 'care'), b).toEqual([]);
  });
  /** Runs one on the simulated Uno. `at` changes the bench as time goes on. */
  async function play(id: string, ms: number, at: (ms: number, set: (name: string, v: number) => void, uno: Uno, said: () => string) => void) {
    const p = readyProject(READY.find((r) => r.id === id)!, 'uno'), b = await compile(`ready-${id}`, p.files);
    if ('errors' in b) throw new Error(b.errors);
    const uno = new Uno(b.hex), bench: Bench = Object.fromEntries(p.wiring.parts.map((x) => [x.id, startValue(x)]));
    let said = '';
    uno.onSerial = (x) => (said += String.fromCharCode(x));
    for (let t = 0; t < ms; t += 20) {
      at(t, (name, v) => { const x = p.wiring.parts.find((q) => q.name === name); if (!x) throw new Error(`${id} has no ${name}`); bench[x.id] = v; }, uno, () => said);
      uno.set(toInputs(p.wiring.parts, bench, 'uno'));
      uno.run(20);
    }
    return { said, uno, pins: uno.pins(), pin: (name: string) => Number(p.wiring.parts.find((q) => q.name === name)!.pins.signal) };
  }
  it('the night light comes on in the dark', async () => {
    let dark = 0;
    const end = await play('nightlight', 1200, (t, set, uno) => { set('Light sensor', t < 600 ? 5 : 95); if (t === 580) dark = Object.values(uno.pins()).filter((q) => q.level).length; });
    expect(dark).toBeGreaterThan(0);
    expect(end.pins[end.pin('Night light')]?.level ?? 0).toBe(0);
  }, 60_000);
  it('the reaction game gives a time', async () => {
    let lit = 0;
    const end = await play('reaction', 4500, (t, set, uno) => { if (!lit && Object.values(uno.pins()).some((q) => q.level && q.duty === 1) && t > 500) lit = t; set('Button', lit && t > lit + 200 ? 1 : 0); });
    expect(end.said).toMatch(/reaction:(1[5-9]|2[0-9])\d/);
  }, 60_000);
  it('the traffic lights stop the cars', async () => {
    let red = false;
    const end = await play('traffic', 8000, (t, set, uno) => { set('Crossing button', t > 200 && t < 400 ? 1 : 0); red ||= Object.values(uno.pins()).filter((q) => q.level).length === 2 || red; });
    expect(red).toBe(true);
    expect(end.pins[end.pin('Green light')]!.level).toBe(1);
  }, 60_000);
  it.each(['moodlamp', 'dice', 'alarm', 'theremin', 'roomtemp'])('%s builds and does something', async (id) => {
    let busy = false;
    const end = await play(id, 2500, (t, set, uno) => {
      for (const n of ['Roll button', 'Button']) try { set(n, t > 300 && t < 500 ? 1 : 0); } catch { /* not in this one */ }
      const s = uno.shown();
      busy ||= Object.values(s.strips).some((c) => c.some(Boolean)) || Object.values(uno.pins()).some((q) => q.level || q.freq) || !!s.display?.join('').trim();
    });
    expect(busy || end.said.trim()).toBeTruthy();
  }, 60_000);
});

describe('live twin', () => {
  const p = { ...readyProject(READY[0]!, 'uno'), slug: 'a' } as Project;
  it('goes into the code once and tells the truth about the pins', async () => {
    const files = addTwin(p)!;
    expect(hasTwin(files)).toBe(true);
    expect(addTwin({ ...p, files })).toEqual(files);
    expect(twinHeader(p)).toMatch(/\{"A0", A0, 'a'/);
    const b = await compile('twin', files);
    if ('errors' in b) throw new Error(b.errors);
    const uno = new Uno(b.hex), bench: Bench = Object.fromEntries(p.wiring.parts.map((x) => [x.id, 10]));
    let raw = '';
    uno.onSerial = (x) => (raw += String.fromCharCode(x));
    uno.set(toInputs(p.wiring.parts, bench, 'uno'));
    for (let i = 0; i < 75; i++) uno.run(20);
    const got = takeTwin(raw), light = p.wiring.parts.find((x) => x.kind === 'light')!, led = p.wiring.parts.find((x) => x.kind === 'led')!;
    expect(got.text).toMatch(/^room:\d+\r?\n/);
    expect(got.text).not.toMatch(/[\x05\x06]/);
    const seen = got.reports.map((r) => readTwin(p, r)).reduce((a, r) => ({ pins: { ...a.pins, ...r.pins }, bench: { ...a.bench, ...r.bench } }));
    expect(seen.bench[light.id]).toBeCloseTo(10, -1);
    expect(seen.pins[Number(led.pins.signal)]).toMatchObject({ level: 1, duty: 1 });
  }, 60_000);
  it('copes with reports cut in half, and with rubbish', () => {
    const a = takeTwin('hi\x05A0:5'), b = takeTwin(`${a.rest}00\x06there`);
    expect([a.text, b.text, b.reports]).toEqual(['hi', 'there', ['A0:500']]);
    expect(readTwin(p, 'A0:999999999,Z9=1,<b>=2,__proto__=1')).toEqual({ pins: {}, bench: {} });
  });
});

describe('current and rewind', () => {
  const p = { ...readyProject(READY[0]!, 'uno'), slug: 'a' } as Project, led = p.wiring.parts.find((x) => x.kind === 'led')!, n = Number(led.pins.signal);
  const on = { [n]: { level: 1, duty: 1, freq: 0 } } as Frame['pins'];
  it('flows only while the light is on, out of the pin and back to GND', () => {
    const now = (pins: Frame['pins']) => Object.entries(flows(p, { pins, bench: {}, shown: NONE, burnt: () => false })).filter(([k]) => k.startsWith(`${led.id}:`)).map(([, f]) => f);
    expect(now({})).toEqual([]);
    const f = now(on);
    expect(f.map((x) => x.back).sort()).toEqual([false, true]);
    expect(f[0]!.mA).toBeGreaterThan(3);
    expect(pulseTime(20)).toBeLessThan(pulseTime(1));
  });
  it('finds the moment something changed', () => {
    const t = new Tape(), f = (ms: number, pins: Frame['pins'], said = ''): Frame => ({ ms, pins, shown: NONE, bench: {}, strain: [], said });
    const off = {};
    for (let i = 0; i < 100; i++) t.add(f(i * 16, i < 40 ? off : on, i < 70 ? '' : 'hello'));
    expect(t.change(99, -1, p)).toBe(40);
    expect(t.change(40, 1, p)).toBe(70);
    expect(t.change(40, -1, p)).toBeNull();
    expect(t.change(0, 1, p)).toBe(40);
    expect(changes(p, t.frames[39]!, t.frames[40]!)).toEqual([`${led.name}: on`]);
    for (let i = 100; i < 20_000; i++) t.add(f(i * 16, on));
    expect(t.frames.length).toBeLessThanOrEqual(4000);
    expect(t.frames.at(-1)!.ms - t.frames[0]!.ms).toBeGreaterThan(50_000);
  });
});

// The screen tests run this one.
it('leaves a compiled night light for the screen tests', async () => {
  const b = await compile('ready-nightlight-screens', readyProject(READY[0]!, 'uno').files);
  if ('errors' in b) throw new Error(b.errors);
  mkdirSync('/tmp/voltwren-hex', { recursive: true });
  writeFileSync('/tmp/voltwren-hex/ready-nightlight.hex', b.hex);
}, 60_000);

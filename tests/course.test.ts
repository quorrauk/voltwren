import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COURSE, courseProject, firstSlip, programAt, textAt, typedBy, type CourseStep } from '../src/content/course';
import { BOARD_LIST } from '../src/model/boards';
import { check } from '../src/model/checks';
import type { Part, Project } from '../src/model/types';
import { Uno } from '../src/sim/uno';
import { startValue, toInputs } from '../src/sim/world';
import { compile } from './avr';

describe('build it yourself', () => {
  it('has a typing step for every number, and each changes the program', () => {
    for (const t of COURSE) for (const b of BOARD_LIST) {
      const m = t.make(b), n = typedBy(m.steps, m.steps.length);
      const top = Math.max(...[...m.code.matchAll(/^(\d+)(?:-(\d+))?\|/gm)].flatMap((x) => [Number(x[1]), Number(x[2] ?? 0)]));
      expect(top, t.id).toBe(n);
      for (let i = 1; i <= n; i++) {
        const rows = programAt(m.code, i);
        expect(rows.some((r) => r.fresh && r.text.trim()), `${t.id} ${i}`).toBe(true);
        expect(firstSlip(textAt(m.code, i), rows), `${t.id} ${i}`).toBeNull();
        expect(firstSlip(textAt(m.code, i - 1), rows), `${t.id} ${i} is done before it starts`).not.toBeNull();
      }
      for (const s of m.steps) if (s.do === 'run') expect(s.options[s.right], t.id).toBeTruthy();
    }
  });
  it('ends wired right on every board', () => {
    for (const t of COURSE) for (const b of BOARD_LIST) {
      const m = t.make(b), p = { slug: '', ...courseProject(t, 'x', b) } as Project;
      p.wiring.parts.push(...m.steps.flatMap((s) => (s.do === 'part' ? [s.part] : [])));
      p.files['main.ino'] = textAt(m.code, typedBy(m.steps, m.steps.length));
      if (t.id === 'build-library') p.meta.libs = ['adafruit/Adafruit NeoPixel@1.15.6'];
      expect(check(p).filter((w) => w.level !== 'care'), `${t.id} ${b}`).toEqual([]);
    }
  });
  it('says what is wrong with a slip, on its line', () => {
    const rows = programAt(COURSE[1]!.make('uno').code, 4), right = textAt(COURSE[1]!.make('uno').code, 4);
    const slip = (from: string, to: string) => firstSlip(right.replace(from, to), rows)!;
    expect(slip('digitalWrite', 'digitalwrite')).toEqual({ line: 8, say: 'You typed digitalwrite. It has to be digitalWrite. Capital letters matter.' });
    expect(slip('HIGH);', 'HIGH)')).toMatchObject({ line: 8, say: expect.stringMatching(/semicolon/) });
    expect(slip('  digitalWrite(LIGHT, HIGH);\n', '')).toMatchObject({ say: expect.stringMatching(/isn't there yet.*digitalWrite\(LIGHT, HIGH\);/) });
    expect(slip('HIGH)', 'LOW)').say).toMatch(/expected HIGH here, and found LOW/);
    expect(firstSlip(right.replace(/\}\n$/, ''), rows)!.say).toMatch(/closing \}/);
    expect(firstSlip(right.replace(/ /g, '  ').replace('void', '// mine\nvoid').replace('const  int', 'const int'), rows)).toBeNull();
    expect(firstSlip('', rows)).not.toBeNull();
  });
});

/** Runs each tutorial up to every Run step, and says what the Uno did. */
type Seen = { said: string; level: (pin: string) => number; changes: (pin: string) => number; lit: number };
const WANT: Record<string, ((s: Seen, pins: (kind: string, i?: number) => string) => void)[]> = {
  'build-light': [(s, p) => expect([s.level(p('led')), s.changes(p('led'))]).toEqual([1, 1]), (s, p) => expect(s.level(p('led'))).toBe(1), (s, p) => expect(s.changes(p('led'))).toBeGreaterThanOrEqual(2), (s, p) => expect(s.changes(p('led'))).toBeGreaterThan(8)],
'build-hello': [(s) => expect(s.said).toBe('Hello, world\r\n'), (s) => expect(s.said).toMatch(/^Hello.*\r\nStill here\r\nStill here/)],
  'build-listen': [(s) => expect(s.said).toMatch(/^count:1\r\ncount:2/), (s) => expect(s.said).toMatch(/count:4\r\ncount:1/)],
  'build-button': [(s) => expect(s.said).toMatch(/1\r\n.*0\r\n/s), (s, p) => expect(s.level(p('led'))).toBe(1), (s, p) => expect([s.level(p('led')), s.changes(p('led'))]).toEqual([0, 2])],
  'build-dial': [(s) => expect(s.said).toMatch(/dial:51\d/), (s, p) => expect(s.changes(p('led'))).toBeGreaterThan(5)],
  'build-bug': [(s, p) => expect(s.level(p('led'))).toBe(1), (s, p) => expect(s.changes(p('led'))).toBe(0)],
  'build-library': [(s) => expect(s.lit).toBe(1), (s) => expect(s.lit).toBe(8), (s) => expect(s.lit).toBeGreaterThan(4)],
  'build-own': [(s, p) => expect(s.changes(p('led'))).toBe(0), (s, p) => { expect(s.changes(p('led'))).toBeGreaterThan(2); expect(s.changes(p('led', 1))).toBeGreaterThan(2); }, (s, p) => expect(s.changes(p('led'))).toBeGreaterThan(1)],
  'build-two': [(s, p) => expect(s.changes(p('led'))).toBeGreaterThan(1), (s, p) => { expect(s.changes(p('led'))).toBeGreaterThan(1); expect(s.changes(p('led', 1))).toBe(2); }],
  'build-real': [(s, p) => expect(s.changes(p('led'))).toBeGreaterThan(5)],
  'build-keep': [(s, p) => expect(s.changes(p('led'))).toBeGreaterThan(5)],
};
const runs = COURSE.flatMap((t) => { const m = t.make('uno'); return m.steps.flatMap((s, i) => (s.do === 'run' ? [i] : [])).map((at, n) => [t.id, n, at] as const); });
it.each(runs)('%s: run %i does what it says', async (id, n, at) => {
  const m = COURSE.find((t) => t.id === id)!.make('uno');
  const parts: Part[] = [...(m.parts ?? []), ...m.steps.slice(0, at).flatMap((s: CourseStep) => (s.do === 'part' ? [s.part] : []))];
  const b = await compile(`course-${id}-${n}`, { 'main.ino': textAt(m.code, typedBy(m.steps, at)) });
  if ('errors' in b) throw new Error(b.errors);
  // The screen tests run these.
  if (id === 'build-hello' || id === 'build-light') { mkdirSync('/tmp/voltwren-hex', { recursive: true }); writeFileSync(`/tmp/voltwren-hex/${id}-${n}.hex`, b.hex); }
  const uno = new Uno(b.hex), bench = Object.fromEntries(parts.map((x) => [x.id, startValue(x)])), changes: Record<number, number> = {}, last: Record<number, number> = {};
  let said = '', lit = 0;
  uno.onSerial = (x) => (said += String.fromCharCode(x));
  for (let ms = 0; ms < (id === 'build-listen' ? 5000 : 3000); ms += 10) {
    for (const x of parts) if (x.kind === 'button') bench[x.id] = ms >= 1000 && ms < 1100 ? 1 : 0;
    if (ms === 2100 && id === 'build-listen') uno.type('r');
    uno.set(toInputs(parts, bench, 'uno'));
    uno.run(10);
    for (const [pin, q] of Object.entries(uno.pins())) { const on = q.level; if (on !== (last[+pin] ?? 0)) changes[+pin] = (changes[+pin] ?? 0) + 1; last[+pin] = on; }
    for (const c of Object.values(uno.shown().strips)) lit = Math.max(lit, Array.from({ length: 8 }, (_, i) => c[i * 3]! + c[i * 3 + 1]! + c[i * 3 + 2]!).filter(Boolean).length);
  }
  const look = WANT[id]?.[n];
  expect(look, `${id} ${n} has no check`).toBeTruthy();
  look!({ said, lit, level: (p) => last[Number(p)] ?? 0, changes: (p) => changes[Number(p)] ?? 0 }, (kind, i = 0) => parts.filter((x) => x.kind === kind)[i]!.pins.signal!);
}, 60_000);

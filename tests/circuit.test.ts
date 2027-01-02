// Circuits of parts: the answers must match the sums a person would do.
import { describe, expect, it } from 'vitest';
import { SAMPLES, sampleCircuit } from '../src/content/circuits';
import { amount, joins, padsOf, PARTS, readAmount, readCircuit, SNAPS, type Circuit, type Item } from '../src/model/circuit';
import { CircuitSim, wireFlow, type Hands } from '../src/sim/circuit';

/** A circuit by name: what each part is, and which join each of its legs is on. */
type Net = Record<string, [string, string, Partial<Item>?]>;
export const made = (net: Net, hands: Hands = {}) => new CircuitSim(
  { name: 'test', snap: false, items: Object.entries(net).map(([id, [kind, , more]]) => ({ id, kind, x: 0, y: 0, turn: 0, ...more })) },
  hands, Object.fromEntries(Object.entries(net).map(([id, [, legs]]) => [id, legs.split(' ')])),
);
const near = (got: number, want: number, by: number, what = '') => expect(Math.abs(got / want - 1), `${what} ${got}, not ${want}`).toBeLessThan(by);
const at = (s: CircuitSim, id: string) => s.readings().get(id)!;
/** Times each rise of a part's reading. */
function rises(s: CircuitSim, id: string, seconds: number, step = seconds / 2000) {
  const out: number[] = []; let was = true;
  for (let t = 0; t < seconds; t += step) { s.run(step); const on = at(s, id).doing > 0.5; if (on && !was) out.push(s.time); was = on; }
  return out;
}
const period = (r: number[]) => (r.at(-1)! - r[1]!) / (r.length - 2);

describe('steady circuits', () => {
  it('shares voltage between resistors', () => {
    const s = made({ b: ['battery', 'p n'], r1: ['resistor', 'p m', { value: 1e3 }], r2: ['resistor', 'm n', { value: 2200 }] });
    s.run(0.01);
    near(at(s, 'r2').volts, (9 * 2200) / 3200, 0.02); near(at(s, 'r1').amps, 9 / 3200, 0.02);
  });
  it('gives an LED its current, and none when it is backwards', () => {
    const s = made({ b: ['battery', 'p n'], r: ['resistor', 'p m', { value: 470 }], d: ['led', 'm n'] });
    s.run(0.01);
    near(at(s, 'd').amps, 0.015, 0.05); near(at(s, 'd').volts, 1.9, 0.03);
    const back = made({ b: ['battery', 'p n', { value: 3 }], r: ['resistor', 'p m', { value: 470 }], d: ['led', 'n m'] });
    back.run(0.01);
    expect(at(back, 'd').amps).toBeGreaterThan(-1e-6); expect(at(back, 'd').doing).toBe(0);
  });
  it('adds up the current at every join', () => {
    const s = made({ b: ['battery', 'p n'], r: ['resistor', 'p c', { value: 220 }], rb: ['resistor', 'p q', { value: 22e3 }], t: ['npn', 'q c n'] });
    s.run(0.02);
    const t = at(s, 't').legs;
    near(t[1]!, at(s, 'r').amps, 0.001); near(t[0]!, at(s, 'rb').amps, 0.001); expect(Math.abs(t[0]! + t[1]! + t[2]!)).toBeLessThan(1e-9);
  });
});

describe('things that switch', () => {
  it('switches with an NPN and with a PNP', () => {
    for (const [hands, lit] of [[{ s: 1 }, true], [{}, false]] as const) {
      const n = made({ b: ['battery', 'p n'], s: ['button', 'p x'], rb: ['resistor', 'x q', { value: 1e4 }], t: ['npn', 'q c n'], r: ['resistor', 'p d', { value: 470 }], d: ['led', 'd c'] }, { ...hands });
      n.run(0.02); expect(at(n, 'd').doing > 0.5).toBe(lit);
      const p = made({ b: ['battery', 'p n'], s: ['button', 'n x'], rb: ['resistor', 'x q', { value: 1e4 }], t: ['pnp', 'q c p'], r: ['resistor', 'c d', { value: 470 }], d: ['led', 'd n'] }, { ...hands });
      p.run(0.02); expect(at(p, 'd').doing > 0.5).toBe(lit);
    }
  });
  it('works a changeover switch and a relay', () => {
    const s = made({ b: ['battery', 'p n'], s: ['button', 'p x'], k: ['relay', 'x n p a b'], r1: ['resistor', 'a d1', { value: 470 }], d1: ['led', 'd1 n'], r2: ['resistor', 'b d2', { value: 470 }], d2: ['led', 'd2 n'] });
    s.run(0.05); expect([at(s, 'd1').doing > 0.5, at(s, 'd2').doing > 0.5]).toEqual([true, false]);
    s.hands = { s: 1 }; s.run(0.05); s.run(0.02); expect([at(s, 'd1').doing > 0.5, at(s, 'd2').doing > 0.5]).toEqual([false, true]);
  });
});

describe('time', () => {
  it('fills a capacitor to 63% in R × C', () => {
    const s = made({ b: ['battery', 'p n'], r: ['resistor', 'p m', { value: 1e4 }], c: ['cap', 'm n', { value: 1e-4 }] });
    s.run(1); near(s.readings().get('c')!.volts, 9 * (1 - (1 - Math.exp(-1))), 0.05, 'average');
    s.run(1e-4); near(at(s, 'c').volts, 9 * (1 - Math.exp(-1)), 0.03);
  });
  it('flashes two transistors in turn, every 1.4 × R × C', () => {
    const s = made({ b: ['battery', 'p n'], r1: ['resistor', 'p e', { value: 470 }], d1: ['led', 'e a'], r2: ['resistor', 'p f', { value: 470 }], d2: ['led', 'f b'], r3: ['resistor', 'p g', { value: 47e3 }], r4: ['resistor', 'p h', { value: 47e3 }], c1: ['cap', 'a h', { value: 1e-5 }], c2: ['cap', 'b g', { value: 1e-5 }], q1: ['npn', 'g a n'], q2: ['npn', 'h b n'] });
    near(period(rises(s, 'd1', 6)), 1.386 * 47e3 * 1e-5, 0.12);
  });
  it('times one pulse from a 555 at 1.1 × R × C', () => {
    const s = made({ b: ['battery', 'p n'], u: ['555', 'n t o p k c c p'], rt: ['resistor', 'p t', { value: 1e4 }], s: ['button', 't n'], r: ['resistor', 'p c', { value: 1e5 }], c: ['cap', 'c n', { value: 1e-5 }], ro: ['resistor', 'o n', { value: 1e3 }] });
    s.run(0.2); expect(at(s, 'u').doing).toBeLessThan(0.6);
    s.hands = { s: 1 }; s.run(0.01); s.hands = {};
    const from = s.time - 0.01; s.run(0.01);
    while (at(s, 'u').doing > 0.5 && s.time < 5) s.run(0.005);
    near(s.time - from, 1.1, 0.03);
  });
  it('repeats with a 555 at 1.44 / ((R1 + 2 × R2) × C), slow and fast', () => {
    for (const C of [1e-5, 1e-8]) {
      const s = made({ b: ['battery', 'p n'], u: ['555', 'n c o p k c d p'], r1: ['resistor', 'p d', { value: 1e4 }], r2: ['resistor', 'd c', { value: 47e3 }], c: ['cap', 'c n', { value: C }], ro: ['resistor', 'o n', { value: 1e3 }] });
      const T = 0.693 * (1e4 + 2 * 47e3) * C;
      near(period(rises(s, 'u', T * 8)), T, 0.03);
    }
  });
  it('hears the note from a speaker', () => {
    const s = made({ b: ['battery', 'p n'], u: ['555', 'n c o p k c d p'], r1: ['resistor', 'p d', { value: 1e4 }], r2: ['resistor', 'd c', { value: 1e4 }], c: ['cap', 'c n', { value: 1e-7 }], co: ['cap', 'o x', { value: 1e-5 }], ro: ['resistor', 'x y', { value: 100 }], ls: ['speaker', 'y n'] });
    s.run(0.3); near(at(s, 'ls').hz, 1.44 / (3e4 * 1e-7), 0.05);
  });
  it('buzzes a relay that switches itself off', () => {
    const s = made({ b: ['battery', 'p n'], k: ['relay', 'a n p a z'], r: ['resistor', 'z n', { value: 1e3 }] });
    const hz = 1 / period(rises(s, 'k', 0.5)); expect(hz).toBeGreaterThan(20); expect(hz).toBeLessThan(200);
  });
});

describe('what goes wrong', () => {
  const broken = (net: Net, id: string, seconds = 2) => { const s = made(net); s.run(seconds); return at(s, id).broken; };
  it('burns an LED with no resistor, but not one with a resistor', () => {
    expect(broken({ b: ['battery', 'p n'], d: ['led', 'p n'] }, 'd')).toMatch(/resistor/);
    expect(broken({ b: ['battery', 'p n'], r: ['resistor', 'p m', { value: 330 }], d: ['led', 'm n'] }, 'd', 5)).toBeNull();
  });
  it('blows a fuse, and leaves it alone under its rating', () => {
    expect(broken({ b: ['battery', 'p n'], f: ['fuse', 'p n'] }, 'f')).toMatch(/fuse/);
    expect(broken({ b: ['battery', 'p n'], f: ['fuse', 'p m'], r: ['resistor', 'm n', { value: 47 }] }, 'f')).toBeNull();
  });
  it('bursts a big capacitor that is backwards, and overheats a small resistor', () => {
    expect(broken({ b: ['battery', 'p n'], c: ['cap', 'n p'] }, 'c', 4)).toMatch(/wrong way round/);
    expect(broken({ b: ['battery', 'p n'], r: ['resistor', 'p n', { value: 15 }] }, 'r', 4)).toMatch(/hot/);
  });
  it('notices a short circuit', () => { const s = made({ b: ['battery', 'p n'], w: ['switch', 'p n'] }, { w: 1 }); s.run(0.1); expect(s.short).toBe(true); });
  it('copes with parts that join nothing', () => { const s = made({ b: ['battery', 'p n'], d: ['led', 'x y'], t: ['npn', 'q r s'], u: ['555', '1 2 3 4 5 6 7 8'] }); s.run(0.02); expect(at(s, 'd').amps).toBeCloseTo(0); });
});

describe('ready-made circuits', () => {
  const open = (id: string, hands: Hands = {}) => { const x = SAMPLES.find((s) => s.id === id)!, c = sampleCircuit(x); return { c, s: new CircuitSim(c, { ...x.hands, ...hands }), id: (kind: string, n = 0) => c.items.filter((i) => i.kind === kind)[n]!.id }; };
  const lit = (o: ReturnType<typeof open>, n = 0, kind = 'led') => { o.s.run(0.02); return o.s.readings().get(o.id(kind, n))!.doing; };
  it('are sound, and nothing burns in the first seconds', () => {
    for (const x of SAMPLES) {
      const c = sampleCircuit(x); expect(readCircuit(c), x.id).toEqual(c);
      const s = new CircuitSim(c, { ...x.hands }); s.run(x.id === 'tone' ? 0.05 : 2); expect([...s.readings()].filter(([, r]) => r.broken), x.id).toEqual([]); expect(s.short, x.id).toBe(false);
      if (x.red) expect(s.between(x.red, x.black!), x.id).not.toBeNull();
      // Every leg goes somewhere, except the ones that are meant to be free.
      const join = joins(c), at = c.items.flatMap((i) => (i.kind === 'wire' ? [] : padsOf(i).map(join)));
      const control = c.items.filter((i) => i.kind === '555').map((i) => join(padsOf(i)[4]!));
      const loose = at.filter((d) => !control.includes(d) && at.filter((e) => e === d).length < 2).length;
      expect(loose, x.id).toBe(0);
    }
  });
  it('light when they should', () => {
    const a = open('light'); expect(lit(a)).toBeLessThan(0.001); a.s.hands = { [a.id('switch')]: 1 }; expect(lit(a)).toBeGreaterThan(0.6);
    for (const [x, y, on] of [[0, 0, false], [1, 0, true], [0, 1, true], [1, 1, false]] as const) { const b = open('stairs'); b.s.hands = { [b.id('changeover')]: x, [b.id('changeover', 1)]: y }; expect(lit(b) > 0.5).toBe(on); }
    const r = open('relay'); expect([lit(r) > 0.5, lit(r, 1) > 0.5]).toEqual([true, false]); r.s.hands = { [r.id('button')]: 1 }; r.s.run(0.05); expect([lit(r) > 0.5, lit(r, 1) > 0.5]).toEqual([false, true]);
    const t = open('transistor'); expect(lit(t)).toBeLessThan(0.01); t.s.hands = { [t.id('button')]: 1 }; expect(lit(t)).toBeGreaterThan(0.6);
    const n = open('night'); expect(lit(n)).toBeLessThan(0.05); n.s.hands = { [n.id('ldr')]: 0.1 }; expect(lit(n)).toBeGreaterThan(0.6);
    const u = open('pulse'); u.s.run(1.5); expect(lit(u)).toBeLessThan(0.01); u.s.hands = { [u.id('button')]: 1 }; u.s.run(0.05); u.s.hands = {}; expect(lit(u)).toBeGreaterThan(0.5); u.s.run(1.2); expect(lit(u)).toBeLessThan(0.01);
  });
  it('keep time', () => {
    const f = open('flasher'); near(period(rises(f.s, f.id('led'), 5)), 1.386 * 0.47, 0.12);
    const u = open('blink555'); near(period(rises(u.s, u.id('led'), 5)), 0.693 * 104e3 * 1e-5, 0.04);
    const t = open('tone'); t.s.run(0.1); near(t.s.readings().get(t.id('speaker'))!.hz, 1.44 / (104e3 * 1e-8), 0.06);
    const c = open('clicker'); c.s.hands = { [c.id('switch')]: 1 }; const T = period(rises(c.s, c.id('led'), 4)); expect(T).toBeGreaterThan(0.1); expect(T).toBeLessThan(1);
    const e = open('share'); e.s.run(0.01); near(e.s.between([10, 4], [10, 7])!, 9 * 2200 / 3200, 0.02);
    const b = open('fuse', {}); b.s.run(1); b.s.hands = { [b.id('switch')]: 1 }; b.s.run(0.5); expect(b.s.readings().get(b.id('fuse'))!.broken).toBeTruthy();
  });
  it('work with snap pieces', () => {
    const l = open('snap-lamp'); expect(lit(l, 0, 'snap-l2')).toBeLessThan(0.001); l.s.hands = { [l.id('snap-s1')]: 1 }; l.s.run(0.5); expect(lit(l, 0, 'snap-l2')).toBeGreaterThan(0.6);
    const d = open('snap-led'); d.s.hands = { [d.id('snap-s2')]: 1 }; expect(lit(d, 0, 'snap-d1')).toBeGreaterThan(0.3);
    const t = open('snap-touch'); expect(lit(t, 0, 'snap-d1')).toBeLessThan(0.01); t.s.hands = { [t.id('snap-tp')]: 1 }; expect(lit(t, 0, 'snap-d1')).toBeGreaterThan(0.1);
    const k = open('snap-dark'); expect(lit(k, 0, 'snap-d1')).toBeLessThan(0.05); k.s.hands = { [k.id('snap-pr')]: 0 }; expect(lit(k, 0, 'snap-d1')).toBeGreaterThan(0.3);
    const y = open('snap-delay'); y.s.hands = { [y.id('snap-s2')]: 1 }; y.s.run(0.5); y.s.hands = {}; y.s.run(2); expect(lit(y, 0, 'snap-d1')).toBeGreaterThan(0.2); y.s.run(40); expect(lit(y, 0, 'snap-d1')).toBeLessThan(0.05);
  });
  it('carry the same current along a wire as goes in and out of it', () => {
    const a = open('light', {}); a.s.hands = { [a.id('switch')]: 1 }; a.s.run(0.02);
    const amps = a.s.readings().get(a.id('led'))!.amps, f = wireFlow(a.c, a.s.readings());
    expect(f.length).toBeGreaterThan(5); for (const x of f) near(Math.abs(x.amps), amps, 0.001);
  });
});

describe('circuit files', () => {
  it('refuses anything odd', () => {
    const ok = sampleCircuit(SAMPLES[0]!);
    for (const bad of [null, {}, { ...ok, name: '' }, { ...ok, items: [{ ...ok.items[0], kind: 'bomb' }] }, { ...ok, items: [{ ...ok.items[0], x: 900 }] }, { ...ok, items: [ok.items[0], ok.items[0]] }, { ...ok, snap: true }, { ...ok, items: [{ id: 'a', kind: 'resistor', x: 1, y: 1, turn: 0, value: -5 }] }]) expect(readCircuit(bad)).toBeNull();
  });
  it('reads and writes sizes the way people do', () => {
    expect([amount(4700, 'Ω'), amount(1e-4, 'F'), amount(1e-8, 'F'), amount(0.0151, 'A'), amount(1e6, 'Ω')]).toEqual(['4.7 kΩ', '100 µF', '10 nF', '15.1 mA', '1 MΩ']);
    expect([readAmount('4.7k', 'Ω'), readAmount('470', 'Ω'), readAmount('100uF', 'F'), readAmount('10 nF', 'F'), readAmount('1M', 'Ω'), readAmount('lots', 'Ω'), readAmount('0', 'Ω')]).toEqual([4700, 470, 1e-4, 1e-8, 1e6, null, null].map((x) => (x === null ? null : expect.closeTo(x, 12))));
  });
  it('joins wires where one ends, not where they only cross', () => {
    const c: Circuit = { name: 'x', snap: false, items: [{ id: 'a', kind: 'wire', x: 0, y: 2, turn: 0, len: 4 }, { id: 'b', kind: 'wire', x: 2, y: 0, turn: 1, len: 4 }, { id: 'c', kind: 'wire', x: 3, y: 2, turn: 1, len: 2 }] };
    const j = joins(c); expect(j([0, 2]) === j([2, 0])).toBe(false); expect(j([0, 2]) === j([3, 4])).toBe(true);
    const s = joins({ ...c, snap: true }); expect(s([0, 2]) === s([2, 0])).toBe(true);
  });
  it('gives every part a name, legs and a way to behave', () => {
    for (const k of [...PARTS, ...SNAPS]) { expect(k.legs.length, k.kind).toBe(k.pads.length); const s = new CircuitSim({ name: 'x', snap: !!k.code, items: [{ id: 'a', kind: k.kind, x: 5, y: 5, turn: 0 }] }); s.run(0.01); expect(s.readings().size).toBe(1); }
  });
});

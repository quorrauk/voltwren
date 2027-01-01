// Works out the voltages and currents in a circuit of parts, moment by moment.
// At each step, the current into every join must add up to zero. Parts that bend that rule, such as
// LEDs and transistors, are guessed as straight lines and corrected until the answer stops moving.
import { alongWire, circuitKind, hasSides, joins, key, modelOf, padsOf, valueOf, type Circuit, type Item, type Model } from '../model/circuit';

/** What a person sets while it runs: a switch is 0 or 1, a dial goes from 0 to 1. */
export type Hands = Record<string, number>;
export interface Reading {
  /** From the first leg to the second, averaged over the last stretch. */
  volts: number; amps: number; watts: number;
  /** Current into each leg. */
  legs: number[];
  /** How bright, how fast or how loud, from 0 to 1. A motor going backwards is below 0. */
  doing: number;
  /** The note, in waves a second. */
  hz: number;
  /** What went wrong, if the part is broken. */
  broken: string | null;
  /** What is wrong now, before it breaks. */
  warn: string | null;
}

const VT = 0.02585;
/** Forward voltage at 15 mA. */
const LED_VOLTS: Record<string, number> = { red: 1.9, yellow: 2, green: 2.1, blue: 3.1, white: 3.1 };
const LED_RS = 6, LED_NVT = 2 * VT;
const IS = 1e-14, GAIN = 200, GAIN_BACK = 4;
const JUNCTION = 5e-9;
const ON = 50, OFF = 1e-10;

interface Live {
  i: Item; m: Model; n: number[]; R: number;
  /** Things that remember: a capacitor's voltage, a coil's current, how hot or fast it is. */
  v: number; a: number; b: number;
  /** The last guess for each junction. */
  j: [number, number];
  on: boolean; wait: number;
  broken: string | null; hot: number;
  sumV: number; sumI: number; sumP: number; sumDo: number; legs: number[];
  /** For notes: the running average, and when it last rose through it. */
  mid: number; was: number; rose: number; hz: number; swing: number;
}

/** Real parts are never exactly what it says on them. This one never changes for the same part. */
function spread(id: string, by: number) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return 1 + by * (((h >>> 0) / 2 ** 32) * 2 - 1);
}

export class CircuitSim {
  time = 0;
  hands: Hands;
  /** Too much current from a battery. */
  short = false;
  private live: Live[] = [];
  private size = 0;
  private v: Float64Array;
  private old: Float64Array;
  private A: Float64Array;
  private z: Float64Array;
  private dt = 1e-5;
  private place = new Map<string, number>();
  private join: (d: [number, number]) => string;
  private ground = -1;
  private counted = 0;
  private watch: [number, number] | null = null;
  trace: [number, number][] = [];

  /** `named` says which join each leg is on. Without it, the dots decide. */
  constructor(public circuit: Circuit, hands: Hands = {}, named?: Record<string, string[]>) {
    this.hands = hands;
    this.join = joins(circuit);
    const node = (k: string) => { let n = this.place.get(k); if (n === undefined) this.place.set(k, (n = this.size++)); return n; };
    for (const i of circuit.items) {
      if (i.kind === 'wire') { node(this.join([i.x, i.y])); continue; }
      const m = modelOf(i), n = named ? named[i.id]!.map(node) : padsOf(i).map((d) => node(this.join(d)));
      // An LED has a small resistance inside it, so it needs a place between the two.
      if (m === 'led') n.push(this.size++);
      if (m === 'battery' && this.ground < 0) this.ground = n[1]!;
      this.live.push({ i, m, n, R: valueOf(i) * (m === 'resistor' || m === 'pot' || m === 'cap' ? spread(i.id, 0.01) : 1), v: 0, a: 0, b: 0, j: [0, 0], on: false, wait: 0, broken: null, hot: 0, sumV: 0, sumI: 0, sumP: 0, sumDo: 0, legs: n.map(() => 0), mid: 0, was: 0, rose: -1, hz: 0, swing: 0 });
    }
    // Two transistors that take turns can both start fully on and stay there. Real ones rarely do, because power
    // never arrives everywhere at once. So the first capacitor from one's collector to another's base starts with some charge.
    const gates = this.live.filter((p) => p.m === 'npn' || p.m === 'pnp');
    for (const p of this.live) {
      if (p.m !== 'cap') continue;
      const [a, b] = p.n as [number, number], way = (from: number, to: number) => gates.find((q) => q.n[1] === from && gates.some((r) => r !== q && r.n[0] === to));
      const one = way(a, b), two = way(b, a), q = one ?? two;
      if (q) { p.v = (q.m === 'npn' ? 3 : -3) * (one ? 1 : -1); break; }
    }
    this.v = new Float64Array(this.size); this.old = new Float64Array(this.size);
    this.A = new Float64Array(this.size * this.size); this.z = new Float64Array(this.size);
  }

  /** The voltage between two dots, or null where nothing is. */
  between(red: [number, number], black: [number, number]): number | null {
    const a = this.place.get(this.join(red)), b = this.place.get(this.join(black));
    return a === undefined || b === undefined ? null : this.v[a]! - this.v[b]!;
  }
  /** Keeps a trace of the voltage between two dots. */
  follow(red: [number, number] | null, black: [number, number] | null) {
    const a = red && this.place.get(this.join(red)), b = black && this.place.get(this.join(black));
    this.watch = a === undefined || b === undefined || a === null || b === null ? null : [a, b];
    this.trace = [];
  }

  private link(a: number, b: number, g: number) {
    const N = this.size, A = this.A;
    A[a * N + a]! += g; A[b * N + b]! += g; A[a * N + b]! -= g; A[b * N + a]! -= g;
  }
  /** Current `i` that flows from `a` to `b` whatever the voltage. */
  private push(a: number, b: number, i: number) { this.z[a]! -= i; this.z[b]! += i; }
  /** How much current changes at `a` and `b` when the voltage from `c` to `d` changes. */
  private steer(a: number, b: number, c: number, d: number, g: number) {
    const N = this.size, A = this.A;
    A[a * N + c]! += g; A[a * N + d]! -= g; A[b * N + c]! -= g; A[b * N + d]! += g;
  }
  /** Keeps a junction's next guess near the last one, because its current grows so fast. */
  private calm(v: number, was: number, nvt: number, is: number) {
    const crit = nvt * Math.log(nvt / (Math.SQRT2 * is));
    if (v > crit && Math.abs(v - was) > 2 * nvt) {
      this.moving = true;
      if (was > 0) { const t = 1 + (v - was) / nvt; return t > 0 ? was + nvt * Math.log(t) : crit; }
      return nvt * Math.log(Math.max(v / nvt, 1e-9));
    }
    return v;
  }
  private moving = false;
  private junction(p: Live, slot: 0 | 1, v: number, nvt: number, is: number): [number, number] {
    const at = (p.j[slot] = this.calm(v, p.j[slot], nvt, is)), e = Math.exp(Math.min(at / nvt, 80));
    return [is * (e - 1), (is / nvt) * e + 1e-12];
  }

  private stamp(p: Live, dt: number) {
    const [a, b, c, d, e] = p.n as [number, number, number, number, number], V = this.v, h = this.hands[p.i.id];
    if (p.broken && p.m !== 'cap') {
      // Burnt parts stop conducting. A burnt transistor or chip does the same here.
      for (let n = 1; n < p.n.length; n++) this.link(p.n[0]!, p.n[n]!, OFF);
      return;
    }
    switch (p.m) {
      case 'battery': { const g = 1 / insideOf(p); this.link(a, b, g); this.push(b, a, p.R * g); break; }
      case 'switch': case 'button': this.link(a, b, h ? ON : OFF); break;
      case 'touch': this.link(a, b, h ? 1 / 100e3 : OFF); break;
      case 'changeover': this.link(a, b, h ? OFF : ON); this.link(a, c, h ? ON : OFF); break;
      case 'resistor': this.link(a, b, 1 / p.R); break;
      case 'fuse': this.link(a, b, 1 / 0.1); break;
      case 'pot': { const t = Math.min(0.999, Math.max(0.001, h ?? 0.5)); this.link(a, b, 1 / (p.R * t)); this.link(b, c, 1 / (p.R * (1 - t))); break; }
      case 'ldr': this.link(a, b, 1 / lightOhms(h ?? 0.5)); break;
      case 'lamp': this.link(a, b, 1 / lampOhms(p.a)); break;
      case 'speaker': this.link(a, b, 1 / 8); break;
      case 'buzzer': this.link(a, b, 1 / 300); break;
      case 'motor': { const g = 1 / 6; this.link(a, b, g); this.push(b, a, p.a * g); break; }
      case 'cap': {
        const g = p.R / dt; this.link(a, b, g); this.push(b, a, p.v * g);
        if (p.broken) this.link(a, b, 1 / 5); else if (hasSides(p.i)) this.link(a, b, 1e-8);
        break;
      }
      case 'diode': { const [i, g] = this.junction(p, 0, V[a]! - V[b]!, 1.8 * VT, 3e-9); this.link(a, b, g); this.push(a, b, i - g * p.j[0]); break; }
      case 'led': {
        const is = ledIs(p); this.link(c, b, 1 / LED_RS);
        const [i, g] = this.junction(p, 0, V[a]! - V[c]!, LED_NVT, is); this.link(a, c, g); this.push(a, c, i - g * p.j[0]); break;
      }
      case 'npn': case 'pnp': {
        // Base, collector, emitter. A PNP is an NPN with every voltage and current the other way round.
        const s = p.m === 'npn' ? 1 : -1, gain = GAIN * spread(p.i.id, 0.05);
        const [f, gf] = this.junction(p, 0, s * (V[a]! - V[c]!), VT, IS), [r, gr] = this.junction(p, 1, s * (V[a]! - V[b]!), VT, IS);
        // The two junctions, then the big current they control.
        this.link(a, c, gf / gain); this.push(a, c, s * (f - gf * p.j[0]) / gain);
        this.link(a, b, gr / GAIN_BACK); this.push(a, b, s * (r - gr * p.j[1]) / GAIN_BACK);
        this.steer(b, c, a, c, gf); this.steer(b, c, a, b, -gr);
        this.push(b, c, s * (f - gf * p.j[0] - (r - gr * p.j[1])));
        this.link(b, c, 1e-9);
        // A junction holds a little charge. Without it, two transistors that flip each other would have to do so in no time at all.
        const q = JUNCTION / dt; this.link(a, c, q); this.push(c, a, p.v * q);
        break;
      }
      case 'relay': {
        const R = 160, L = 0.3, g = 1 / (R + L / dt); this.link(a, b, g); this.push(a, b, (L / dt) * p.a * g);
        this.link(c, d, p.on ? OFF : ON); this.link(c, e, p.on ? ON : OFF);
        break;
      }
      case '555': {
        const [gnd, trig, out, reset, ctrl, thres, dis, vcc] = p.n as [number, number, number, number, number, number, number, number];
        this.link(vcc, ctrl, 1 / 5000); this.link(ctrl, gnd, 1 / 10000);
        this.link(vcc, gnd, 1 / 2000); this.link(trig, gnd, 1e-8); this.link(thres, gnd, 1e-8); this.link(reset, vcc, 1e-6);
        const live = this.old[vcc]! - this.old[gnd]! > 3;
        // High, its output sits about 1.4 V under the supply, like the real chip.
        if (live && p.on) { this.link(vcc, out, 1 / 10); this.push(vcc, out, -1.4 / 10); } else this.link(out, gnd, live ? 1 / 8 : OFF);
        this.link(dis, gnd, live && !p.on ? 1 / 12 : OFF);
        break;
      }
    }
  }

  /** Gaussian elimination, swapping rows to keep the sums accurate. Leaves the answer in `z`. */
  private solve(): boolean {
    const N = this.size, A = this.A, z = this.z;
    for (let k = 0; k < N; k++) {
      let best = k;
      for (let r = k + 1; r < N; r++) if (Math.abs(A[r * N + k]!) > Math.abs(A[best * N + k]!)) best = r;
      const top = A[best * N + k]!;
      if (!(Math.abs(top) > 1e-18)) return false;
      if (best !== k) { for (let c = k; c < N; c++) { const t = A[k * N + c]!; A[k * N + c] = A[best * N + c]!; A[best * N + c] = t; } const t = z[k]!; z[k] = z[best]!; z[best] = t; }
      for (let r = k + 1; r < N; r++) {
        const f = A[r * N + k]! / top;
        if (!f) continue;
        for (let c = k + 1; c < N; c++) A[r * N + c]! -= f * A[k * N + c]!;
        z[r]! -= f * z[k]!;
      }
    }
    for (let k = N - 1; k >= 0; k--) { let t = z[k]!; for (let c = k + 1; c < N; c++) t -= A[k * N + c]! * z[c]!; z[k] = t / A[k * N + k]!; }
    return true;
  }

  private attempt(dt: number): boolean {
    const N = this.size;
    for (let tries = 0; tries < 12; tries++) {
      this.A.fill(0); this.z.fill(0); this.moving = false;
      for (let n = 0; n < N; n++) this.A[n * N + n] = 1e-10;
      if (this.ground >= 0) this.A[this.ground * N + this.ground]! += 1;
      for (const p of this.live) this.stamp(p, dt);
      if (!this.solve()) return false;
      let far = 0;
      for (let n = 0; n < N; n++) { const d = Math.abs(this.z[n]! - this.v[n]!); if (d > far) far = d; this.v[n] = this.z[n]!; }
      if (!Number.isFinite(far)) return false;
      if (far < 1e-5 && !this.moving) return true;
    }
    return false;
  }

  /** Runs for `seconds` of the circuit's own time. Stops early if it has used up `budget` milliseconds of ours. Gives the time it managed. */
  run(seconds: number, budget = Infinity): number {
    if (!this.size) return seconds;
    const end = this.time + seconds, began = this.time, clock = performance.now();
    for (const p of this.live) { p.sumV = p.sumI = p.sumP = p.sumDo = 0; p.legs.fill(0); }
    this.counted = 0; this.short = false;
    const supply = Math.max(1.5, this.live.reduce((n, p) => n + (p.m === 'battery' ? p.R : 0), 0));
    for (let steps = 0; this.time < end - 1e-9; steps++) {
      if ((steps & 15) === 15 && performance.now() - clock > budget) break;
      let dt = Math.min(this.dt, end - this.time);
      this.old.set(this.v);
      const guesses = this.live.map((p) => [p.j[0], p.j[1]] as [number, number]);
      for (;;) {
        const ok = this.attempt(dt);
        if (ok && (dt <= 1e-6 || !this.tooFar(supply))) break;
        if (dt <= 1e-9) break; // Carry on with the best guess rather than freeze.
        dt = Math.max(1e-9, ok ? dt / 2 : dt / 8);
        this.v.set(this.old);
        this.live.forEach((p, n) => { p.j[0] = guesses[n]![0]; p.j[1] = guesses[n]![1]; });
      }
      this.time += dt;
      const changed = this.live.map((p) => this.after(p, dt)).some(Boolean);
      this.dt = changed ? Math.min(dt, 2e-5) : Math.min(2e-3, Math.max(dt, 1e-7) * 1.5);
      this.counted += dt;
      if (this.watch) { const last = this.trace.at(-1); if (!last || this.time - last[0] > 2e-5) { this.trace.push([this.time, this.v[this.watch[0]]! - this.v[this.watch[1]]!]); if (this.trace.length > 60_000) this.trace.splice(0, 20_000); } }
    }
    return this.time - began;
  }

  /** True if something moved too much in one step to trust the timing. */
  private tooFar(supply: number): boolean {
    for (const p of this.live) {
      if (p.m === 'cap' && Math.abs(this.v[p.n[0]!]! - this.v[p.n[1]!]! - p.v) > supply / 30) return true;
      if (p.m === '555' && !p.broken) {
        const [gnd, trig, , , ctrl, thres] = p.n as number[], V = this.v, g = V[gnd!]!, two = V[ctrl!]! - g;
        if (p.on ? V[thres!]! - g > two * 1.01 && this.old[thres!]! - g < two : V[trig!]! - g < two * 0.49 && this.old[trig!]! - g > two / 2) return true;
      }
    }
    return false;
  }

  /** What each part remembers once a step is settled. True if something switched. */
  private after(p: Live, dt: number): boolean {
    const V = this.v, [a, b] = p.n as [number, number], v = V[a]! - V[b]!;
    let i = 0, now = 0, switched = false, legs: number[] | null = null;
    const sound = (x: number) => this.hear(p, x, dt);
    const burn = (why: string, heat: number) => { p.hot = Math.max(0, p.hot + heat * dt); if (p.hot > 1 && !p.broken) { p.broken = why; switched = true; } };
    if (p.broken && p.m !== 'cap') { p.sumV += v * dt; return false; }
    switch (p.m) {
      case 'battery': i = (v - p.R) / insideOf(p); p.hot = Math.max(0, Math.min(1, p.hot + (-i > (p.R >= 9 ? 1 : 3) ? dt / 0.1 : -dt / 0.3))); if (p.hot > 0.5) this.short = true; break;
      case 'switch': case 'button': i = v * (this.hands[p.i.id] ? ON : OFF); break;
      case 'touch': i = this.hands[p.i.id] ? v / 100e3 : 0; break;
      case 'changeover': { const h = !!this.hands[p.i.id], o = V[p.n[h ? 2 : 1]!]!; i = (V[a]! - o) * ON; legs = h ? [i, 0, -i] : [i, -i, 0]; break; }
      case 'resistor': i = v / p.R; burn('It got too hot. An ordinary resistor can take a quarter of a watt.', (v * i) / 0.25 > 2 ? ((v * i) / 0.25 - 1) / 6 : -0.5); break;
      case 'fuse': { i = v / 0.1; burn('The fuse blew, which is its job. Find out why before you fit a new one.', (i / p.R) ** 2 > 1.3 ? (i / p.R) ** 2 * 2 : -1); break; }
      case 'pot': { const t = Math.min(0.999, Math.max(0.001, this.hands[p.i.id] ?? 0.5)), c = p.n[2]!, one = v / (p.R * t), two = (V[b]! - V[c]!) / (p.R * (1 - t)); i = one; legs = [one, two - one, -two]; burn('Too much current went through one end of it.', one * one * p.R * t > 0.5 || two * two * p.R * (1 - t) > 0.5 ? 0.6 : -0.5); break; }
      case 'ldr': i = v / lightOhms(this.hands[p.i.id] ?? 0.5); break;
      case 'lamp': {
        i = v / lampOhms(p.a); const share = (v * i) / 3; p.a += ((share - p.a) * dt) / 0.06; now = Math.min(1, Math.max(0, p.a) ** 2);
        burn('It had too much voltage. This bulb takes 6 V.', share > 1.9 ? share / 3 : -1); break;
      }
      case 'speaker': i = v / 8; sound(v); now = Math.min(1, p.swing / 1.5); burn('Steady current cooked its coil. Put a capacitor or a resistor in line with it.', v * i > 1.5 ? 0.3 : -0.3); break;
      case 'buzzer': i = v / 300; now = v > 2 ? Math.min(1, v / 6) : 0; break;
      case 'motor': { i = (v - p.a) / 6; const pull = Math.abs(i) > 0.015 || Math.abs(p.a) > 0.05 ? (v - p.a) - Math.sign(p.a || v) * 0.09 : -p.a * 10; p.a += (pull * dt) / 0.15; now = Math.max(-1, Math.min(1, p.a / 6)); break; }
      case 'cap': {
        i = (p.R * (v - p.v)) / dt; p.v = v;
        if (hasSides(p.i)) burn('It was the wrong way round. A real one can get hot and burst.', v < -1.2 ? 0.8 : -1);
        break;
      }
      case 'diode': i = p.j[0] > -1 ? 3e-9 * (Math.exp(Math.min(p.j[0] / (1.8 * VT), 80)) - 1) : 0; burn('Too much current went through it.', i > 0.4 ? i : -1); break;
      case 'led': {
        i = (V[p.n[2]!]! - V[b]!) / LED_RS; now = Math.min(1, Math.max(0, i / 0.02)); legs = [i, -i, 0];
        burn(v < 0 ? 'It was backwards, with too much voltage on it.' : 'Too much current went through it. Use a bigger resistor.', v < -9 ? 1 : i > 0.035 ? (i / 0.035) ** 2 * 1.5 : -1); break;
      }
      case 'npn': case 'pnp': {
        const s = p.m === 'npn' ? 1 : -1, gain = GAIN * spread(p.i.id, 0.05), x = (j: number) => IS * (Math.exp(Math.min(j / VT, 80)) - 1);
        const f = x(p.j[0]), r = x(p.j[1]), base = s * (f / gain + r / GAIN_BACK), col = s * (f - r - r / GAIN_BACK);
        p.v = V[a]! - V[p.n[2]!]!;
        i = col; legs = [base, col, -base - col]; now = Math.min(1, Math.abs(col) / 0.1);
        const heat = Math.abs(col * (V[b]! - V[p.n[2]!]!)) + Math.abs(base) * 0.7;
        burn('Too much current went through it. A small transistor takes about 200 mA, and its base needs a resistor.', Math.abs(col) > 0.25 || Math.abs(base) > 0.06 || heat > 0.8 ? 3 : -2); break;
      }
      case 'relay': {
        const L = 0.3; p.a = (v + (L / dt) * p.a) / (160 + L / dt); i = p.a;
        const want = Math.abs(p.a) > (p.on ? 0.012 : 0.036);
        // The contact takes a few thousandths of a second to move.
        if (want !== p.on) { p.wait += dt; if (p.wait > 0.004) { p.on = want; p.wait = 0; switched = true; p.was++; } } else p.wait = 0;
        const c = p.n[2]!, o = p.n[p.on ? 4 : 3]!, through = (V[c]! - V[o]!) * ON;
        legs = p.on ? [i, -i, through, 0, -through] : [i, -i, through, -through, 0]; now = p.on ? 1 : 0; break;
      }
      case '555': {
        const [gnd, trig, out, reset, ctrl, thres, dis, vcc] = p.n as [number, number, number, number, number, number, number, number];
        const g = V[gnd]!, full = V[vcc]! - g, two = V[ctrl]! - g, was = p.on;
        if (full < 3 || V[reset]! - g < 0.7) p.on = false; else if (V[trig]! - g < two / 2) p.on = true; else if (V[thres]! - g > two) p.on = false;
        switched = was !== p.on;
        const high = was ? (V[vcc]! - 1.4 - V[out]!) / 10 : 0, low = was ? 0 : (V[out]! - g) / 8, drain = was ? 0 : (V[dis]! - g) / 12, own = full / 2000 + (V[vcc]! - V[ctrl]!) / 5000;
        i = own + high; now = was ? 1 : 0;
        legs = [-(own + low + drain), 0, low - high, 0, 0, 0, drain, own + high];
        burn('It had more than 16 V, or its supply was the wrong way round.', full > 16.5 || full < -1 ? 4 : -1);
        if (Math.abs(high) > 0.25 || low > 0.25) burn('Its output had to give too much current. 200 mA is the most.', 4);
        break;
      }
      case 'wire': break;
    }
    p.sumV += v * dt; p.sumI += i * dt; p.sumP += Math.abs(v * i) * dt; p.sumDo += now * dt;
    (legs ?? [i, -i]).forEach((x, n) => (p.legs[n]! += x * dt));
    return switched;
  }

  /** Finds the note: how often the voltage rises through its own average. */
  private hear(p: Live, x: number, dt: number) {
    p.mid += ((x - p.mid) * Math.min(1, dt / 0.02));
    p.swing = Math.max(Math.abs(x - p.mid), p.swing * Math.exp(-dt / 0.05));
    const side = x - p.mid, edge = p.swing * 0.2;
    if (p.was <= 0 && side > edge) { if (p.rose >= 0) { const hz = 1 / (this.time - p.rose); p.hz = p.hz ? p.hz * 0.7 + hz * 0.3 : hz; } p.rose = this.time; p.was = 1; } else if (side < -edge) p.was = -1;
    if (this.time - p.rose > 0.2 || p.swing < 0.03) p.hz = 0;
  }

  /** What every part did in the last stretch. */
  readings(): Map<string, Reading> {
    const t = this.counted || 1, out = new Map<string, Reading>();
    for (const p of this.live) {
      const volts = p.sumV / t, amps = p.sumI / t, watts = p.sumP / t;
      out.set(p.i.id, { volts, amps, watts, legs: p.legs.slice(0, circuitKind(p.i.kind)!.pads.length).map((x) => x / t), doing: p.sumDo / t, hz: p.m === 'speaker' ? p.hz : 0, broken: p.broken, warn: !p.broken && p.m !== 'battery' && p.hot > 0.15 ? 'Too hot' : null });
    }
    return out;
  }
  /** Takes the broken part out and fits a new one. */
  mend(id?: string) { for (const p of this.live) if (!id || p.i.id === id) { p.broken = null; p.hot = 0; } }
}

/** Resistance inside a battery. A small 9 V one has more than AA cells do. */
const insideOf = (p: Live) => (p.R >= 9 ? 2 : 0.15 * Math.max(1, p.R / 1.5));
const ledIs = (p: Live) => 0.015 * Math.exp(-((LED_VOLTS[p.i.colour ?? circuitKind(p.i.kind)!.colour ?? 'red']! - 0.015 * LED_RS) / LED_NVT));
/** From 200 kΩ in the dark down to 400 Ω in bright light. */
export const lightOhms = (x: number) => 200e3 * (400 / 200e3) ** Math.min(1, Math.max(0, x));
/** A 6 V, 0.5 A bulb: 12 Ω when hot, and far less when cold. */
const lampOhms = (heat: number) => 2 + 10 * Math.min(1.5, Math.sqrt(Math.max(0, heat)));

/** Current along each wire, from its first end to its last, worked out from what goes in and out at its dots. Long wires are in lengths between joins. */
export function wireFlow(c: Circuit, now: Map<string, Reading>): { id: string; from: [number, number]; to: [number, number]; amps: number }[] {
  const place = new Map<string, number>(), need: number[] = [], runs: { id: string; from: [number, number]; to: [number, number]; a: number; b: number; g: number }[] = [];
  const at = (d: [number, number]) => { const s = key(d); let n = place.get(s); if (n === undefined) { place.set(s, (n = place.size)); need.push(0); } return n; };
  const ends = new Set(c.items.flatMap((i) => padsOf(i).map(key)));
  for (const w of c.items) {
    if (w.kind !== 'wire') continue;
    const stops = alongWire(w).filter((d) => c.snap || ends.has(key(d)));
    for (let n = 1; n < stops.length; n++) { const from = stops[n - 1]!, to = stops[n]!; runs.push({ id: w.id, from, to, a: at(from), b: at(to), g: 1 / (Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1])) }); }
  }
  for (const i of c.items) if (i.kind !== 'wire') padsOf(i).forEach((d, n) => { const k = place.get(key(d)); if (k !== undefined) need[k]! += now.get(i.id)?.legs[n] ?? 0; });
  // A small puzzle of the same kind as the big one, with every wire as a tiny resistor.
  const N = place.size, A = Array.from({ length: N }, () => new Float64Array(N)), z = need.map((x) => -x);
  for (let n = 0; n < N; n++) A[n]![n] = 1e-9;
  for (const r of runs) { A[r.a]![r.a]! += r.g; A[r.b]![r.b]! += r.g; A[r.a]![r.b]! -= r.g; A[r.b]![r.a]! -= r.g; }
  for (let k = 0; k < N; k++) for (let r = k + 1; r < N; r++) { const f = A[r]![k]! / A[k]![k]!; if (f) { for (let x = k; x < N; x++) A[r]![x]! -= f * A[k]![x]!; z[r]! -= f * z[k]!; } }
  for (let k = N - 1; k >= 0; k--) { for (let x = k + 1; x < N; x++) z[k]! -= A[k]![x]! * z[x]!; z[k]! /= A[k]![k]!; }
  return runs.map((r) => ({ id: r.id, from: r.from, to: r.to, amps: (z[r.a]! - z[r.b]!) * r.g }));
}

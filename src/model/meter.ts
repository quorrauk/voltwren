// A multimeter for the simulator: the volts between any two points, worked out from what the pins and parts are doing.
import type { Pins } from '../sim/types';
import { toInputs, type Bench } from '../sim/world';
import { BOARDS, pinNumber } from './boards';
import { connections } from './diagram';
import { ledMilliamps, ledOhms, ledVolts } from './sums';
import type { Board, Part, Project } from './types';

/** Somewhere a probe can touch: "pin:9" on the board, or "part:led-1:0" for the first leg of a part. */
export type Point = string;
export interface Volts { volts: number | null; /** Why it reads that, or why it can't. */ why: string }
export interface Reading { volts: number | null; lines: string[] }

export interface Power { project: Project; pins: Pins; bench: Bench; burnt: (part: string) => boolean }

export function pointName(at: Point, p: Project): string {
  const [kind, id, row] = at.split(':');
  if (kind === 'pin') return id === 'GND' || id === 'VIN' ? id! : id === '5V' || id === '3V3' ? `the ${id} pin` : `pin ${id}`;
  const part = p.wiring.parts.find((x) => x.id === id);
  return part ? `${part.name}, ${connections(part, p.meta.board)[Number(row)]?.label ?? '?'}` : '?';
}
/** Every place a probe can go. */
export function points(p: Project): Point[] {
  const b = BOARDS[p.meta.board];
  return [...new Set([...b.left, ...b.right].map((x) => `pin:${x}`)), ...p.wiring.parts.flatMap((x) => connections(x, p.meta.board).map((_, i) => `part:${x.id}:${i}`))];
}

const pulledUp = (files: Record<string, string>) => Object.values(files).some((t) => /INPUT_PULLUP|PULL_UP/.test(t));
const n2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2);

/** Volts at one board pin, measured from GND. */
function atPin(id: string, w: Power): Volts {
  const board = w.project.meta.board, V = BOARDS[board].volts, name = `Pin ${id}`;
  if (id === 'GND') return { volts: 0, why: 'GND is the 0 V that everything is measured from.' };
  if (id === '5V') return { volts: 5, why: 'The 5V pin gives the 5 V that comes in through USB.' };
  if (id === '3V3') return { volts: 3.3, why: 'The 3V3 pin gives a steady 3.3 V.' };
  if (id === 'VIN') return { volts: null, why: 'VIN is where a battery or plug goes in. Nothing is joined to it here.' };
  const n = pinNumber(board, id), parts = w.project.wiring.parts, inputs = toInputs(parts, w.bench, board);
  const mine = (kind: string, key = 'signal') => parts.find((x) => x.kind === kind && x.pins[key] === id);
  if (inputs.volts[n] !== undefined) return { volts: inputs.volts[n]!, why: `${name} gets ${n2(inputs.volts[n]!)} V from ${parts.find((x) => ['dial', 'light', 'temperature'].includes(x.kind) && x.pins.signal === id)!.name}.` };
  const button = mine('button');
  if (button) {
    if (inputs.levels[n] === 0) return { volts: 0, why: `${button.name} is pressed, so it joins pin ${id} to GND.` };
    if (pulledUp(w.project.files)) return { volts: V, why: `${button.name} isn't pressed, so the pull-up inside the board holds pin ${id} at ${V} V.` };
    return { volts: null, why: `${button.name} isn't pressed and your code has no pull-up, so nothing holds pin ${id} still. The number would wander.` };
  }
  if (mine('distance', 'echo')) return { volts: 0, why: `${name} only gets very short pulses from the echo. A meter is too slow to see them.` };
  if (parts.some((x) => ['display', 'oled', 'motion'].includes(x.kind) && (x.pins.sda === id || x.pins.scl === id))) return { volts: V, why: `${name} rests at ${V} V between messages. The messages are too quick for a meter.` };
  const s = w.pins[n];
  if (!s) return { volts: null, why: `Your program doesn't drive pin ${id}, and nothing else does. The number would wander.` };
  if (s.duty > 0 && s.duty < 1) return { volts: V * s.duty, why: `${name} switches on and off quickly and is on ${Math.round(s.duty * 100)}% of the time. A meter shows the average: ${V} V × ${Math.round(s.duty * 100)}%.` };
  return s.level ? { volts: V, why: `${name} is HIGH, so it gives ${V} V.` } : { volts: 0, why: `${name} is LOW, so it sits at 0 V.` };
}

/** Volts at one point, measured from GND. */
export function at(point: Point, w: Power): Volts {
  const [kind, id, row] = point.split(':'), board = w.project.meta.board;
  if (kind === 'pin') return atPin(id!, w);
  const x = w.project.wiring.parts.find((p) => p.id === id), c = x && connections(x, board)[Number(row)];
  if (!x || !c) return { volts: null, why: 'That point has gone. Pick another.' };
  if (x.kind === 'light' && c.via) return x.pins.signal ? atPin(x.pins.signal, w) : { volts: null, why: `Pick a pin for ${x.name} first.` };
  const from = atPin(c.to, w);
  if (x.kind !== 'led' || !c.via) return from;
  return pastResistor(x, from, w);
}
/** An LED's long leg sits after the resistor, so it has fewer volts than the pin. */
function pastResistor(x: Part, from: Volts, w: Power): Volts {
  const board: Board = w.project.meta.board, V = BOARDS[board].volts;
  if (!from.volts) return { volts: 0, why: `${x.name} is off, so its long leg is at 0 V.` };
  if (w.burnt(x.id)) return { volts: from.volts, why: `${x.name} is burnt out. No current flows, so the resistor uses up no volts and the long leg has the pin's full voltage.` };
  const f = Math.min(ledVolts(x), V), share = from.volts / V;
  const colour = x.options?.colour ?? 'red';
  return { volts: f * share, why: `${x.name} is ${colour}, so it keeps about ${f} V${share < 1 ? ` while it is on, which is ${Math.round(share * 100)}% of the time` : ''}. The ${ledOhms(x)} Ω resistor uses up the rest, with ${ledMilliamps(x, board).toFixed(1)} mA going through both.` };
}

/** What a meter would show, set to DC volts. */
export function read(red: Point, black: Point, w: Power): Reading {
  if (red === black) return { volts: 0, lines: ['Both probes are on the same point, so there is no difference to measure.'] };
  const a = at(red, w), b = at(black, w);
  const why = [a.why, ...(b.why === a.why || black === 'pin:GND' ? [] : [b.why])];
  if (a.volts === null || b.volts === null) return { volts: null, lines: why };
  const v = a.volts - b.volts;
  if (black !== 'pin:GND' && b.volts !== 0) why.push(`The meter shows the difference: ${n2(a.volts)} V − ${n2(b.volts)} V = ${n2(v)} V.`);
  if (v < -0.005) why.push('The minus sign means the probes are the other way round. It does no harm.');
  return { volts: Math.abs(v) < 0.005 ? 0 : v, lines: why };
}

/** Compares a real meter's reading with the simulator's. */
export function compare(real: number, sim: number): { ok: boolean; text: string } {
  const off = Math.abs(real - sim);
  if (off <= Math.max(0.25, Math.abs(sim) * 0.1)) return { ok: true, text: 'That matches. Real parts and USB sockets vary a little, so a small difference is normal.' };
  if (Math.abs(real + sim) <= Math.max(0.25, Math.abs(sim) * 0.1)) return { ok: false, text: 'Right size, wrong sign. Swap your two probes.' };
  if (Math.abs(real) < 0.1) return { ok: false, text: 'Your real circuit has nothing there. Check that the board has power, both probes touch metal, and every GND is joined together. Then follow the wire back towards the pin, measuring as you go.' };
  if (Math.abs(real) > Math.abs(sim)) return { ok: false, text: 'Yours is higher. Something further along may not be joined, so no current flows. Check the wire to GND and which way round the part is.' };
  return { ok: false, text: 'Yours is lower. Something may be taking too much current, or a wire may be loose. Look for a wire in the wrong row. Pull out the USB cable if anything smells or gets hot.' };
}

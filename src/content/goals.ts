import type { PinState, Run } from '../sim/types';
import type { Goal } from './types';

export const pinAt = (r: Run, ms: number, n: number): PinState => r.samples[Math.min(r.samples.length, Math.max(1, Math.round(ms / 10))) - 1]?.pins[n] ?? { level: 0, freq: 0, duty: 0 };
/** How many times a pin switches between two times. */
export function switches(r: Run, n: number, from = 0, to = Infinity): number {
  let was: number | undefined, count = 0;
  for (const s of r.samples) {
    if (s.ms < from || s.ms > to) continue;
    const v = s.pins[n]?.level ?? 0;
    if (was !== undefined && v !== was) count++;
    was = v;
  }
  return count;
}
/** The longest time a pin stays on without a break. */
export function longestOn(r: Run, n: number): number {
  let best = 0, now = 0;
  for (const s of r.samples) best = Math.max(best, (now = s.pins[n]?.level ? now + 10 : 0));
  return best;
}
export const duties = (r: Run, n: number) => r.samples.map((s) => s.pins[n]?.duty ?? 0);
export const readings = (r: Run, name: string) => [...r.serial.matchAll(new RegExp(`(?:^|,)\\s*${name}:\\s*(-?[\\d.]+)`, 'gm'))].map((m) => Number(m[1]));
/** The colour of one light on a strip at a time: red, green, blue. */
export const colourAt = (r: Run, ms: number, pin: number, light: number): number[] => {
  const s = r.samples[Math.min(r.samples.length, Math.max(1, Math.round(ms / 10))) - 1]?.strips[pin];
  return s ? [...s.subarray(light * 3, light * 3 + 3)] : [0, 0, 0];
};
/** How many dots are lit in part of the OLED screen. */
export const dotsLit = (r: Run, ms: number, x: [number, number], y: [number, number]) => {
  const d = r.samples[Math.min(r.samples.length, Math.max(1, Math.round(ms / 10))) - 1]?.oled;
  let n = 0;
  for (let j = y[0]; d && j < y[1]; j++) for (let i = x[0]; i < x[1]; i++) n += d[j * 128 + i]!;
  return n;
};
export const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
export const angleAt = (r: Run, ms: number, n: number) => {
  const p = pinAt(r, ms, n);
  return p.freq ? ((p.duty / p.freq) * 1e6 - 544) / (1856 / 180) : NaN;
};
export const goal = (say: string, test: Goal['test']): Goal => ({ say, test });

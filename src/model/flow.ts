// How much current each wire carries, and which way it goes, worked out from what the pins and parts are doing.
import type { Pins, Shown } from '../sim/types';
import { partDoing, startValue, type Bench } from '../sim/world';
import { BOARDS, pinNumber } from './boards';
import { connections } from './diagram';
import { kindOf } from './parts';
import { ledMilliamps } from './sums';
import type { Part, Project } from './types';

export interface Flow {
  mA: number;
  /** True when it goes from the part back to the board. */
  back: boolean;
  /** True when it comes from a typical figure and not from a sum. */
  rough: boolean;
}
export interface Now { pins: Pins; bench: Bench; shown: Shown; burnt: (part: string) => boolean }

/** What one part takes, in mA, or 0 when nothing flows. */
function takes(x: Part, p: Project, now: Now): { mA: number; rough: boolean } {
  const board = p.meta.board, V = BOARDS[board].volts, v = now.bench[x.id] ?? startValue(x), doing = partDoing(x, now.pins, board);
  const sure = (mA: number) => ({ mA, rough: false }), about = (mA: number) => ({ mA, rough: true });
  switch (x.kind) {
    case 'led': return sure(now.burnt(x.id) ? 0 : ledMilliamps(x, board) * (doing.bright ?? 0));
    case 'button': return about(v === 1 && Object.values(p.files).some((t) => /INPUT_PULLUP|PULL_UP/.test(t)) ? V / 35 : 0);
    case 'dial': return about(V / 10);
    // The fixed 10 kΩ resistor sees the same volts as the pin.
    case 'light': return about((V * v) / 100 / 10);
    case 'temperature': return about(0.05);
    case 'buzzer': return about(doing.hz ? 10 : 0);
    case 'servo': return about(10);
    case 'strip': {
      const lit = now.shown.strips[pinNumber(board, x.pins.signal ?? '')];
      // Each colour of each light takes up to 20 mA, and each chip about 1 mA even when dark.
      return about(lit ? lit.reduce((n, c) => n + (c / 255) * 20, 0) + lit.length / 3 : 0);
    }
    case 'other': return about(0);
    default: return about(kindOf(x.kind).draws);
  }
}

/** The current in every wire, by "part id:row". Wires that only carry a signal have next to none, so they are left out. */
export function flows(p: Project, now: Now): Record<string, Flow> {
  const out: Record<string, Flow> = {};
  for (const x of p.wiring.parts) {
    const { mA, rough } = takes(x, p, now);
    if (mA <= 0) continue;
    const list = connections(x, p.meta.board), fed = list.some((c) => c.to === '5V' || c.to === '3V3');
    list.forEach((c, i) => {
      const gnd = c.to === 'GND', supply = c.to === '5V' || c.to === '3V3';
      // With its own power wire, a part only listens to its signal wire.
      if (gnd || supply || !fed) out[`${x.id}:${i}`] = { mA, rough, back: gnd };
    });
  }
  return out;
}
/** Seconds for one pulse to move along. More current goes faster, but ten times as much doesn't go ten times as fast. */
export const pulseTime = (mA: number) => Math.round((2.2 / (1 + 1.6 * Math.log10(1 + 5 * mA))) * 100) / 100;
export const mAText = (f: Flow) => `${f.rough ? 'about ' : ''}${f.mA < 1 ? f.mA.toFixed(1) : f.mA < 10 ? String(Math.round(f.mA * 10) / 10) : Math.round(f.mA)} mA`;

// Turns the parts on the bench into electrical inputs, and pin outputs back into what the parts do.
import { BOARDS, pinNumber } from '../model/boards';
import { kindOf, lightsOn } from '../model/parts';
import type { Board, Part } from '../model/types';
import type { Inputs, PinState, Pins } from './types';

/** What the person has set on the bench: part id to value. A pressed button is 1. A part's second value is under "id/key". */
export type Bench = Record<string, number>;

export const startValue = (p: Part): number => {
  const i = kindOf(p.kind).input;
  return i && i !== 'press' ? i.start : 0;
};

export function toInputs(parts: Part[], bench: Bench, board: Board): Inputs {
  const out: Inputs = { levels: {}, volts: {}, sonar: [], display: false, oled: false, motion: null, strips: [] };
  const supply = BOARDS[board].volts;
  const onI2c = (p: Part) => p.pins.sda === BOARDS[board].i2c.sda && p.pins.scl === BOARDS[board].i2c.scl;
  for (const p of parts) {
    const v = bench[p.id] ?? startValue(p);
    const n = pinNumber(board, p.pins.signal ?? '');
    if (p.kind === 'button' && n >= 0 && v === 1) out.levels[n] = 0; // it joins the pin to GND
    else if ((p.kind === 'dial' || p.kind === 'light') && n >= 0) out.volts[n] = (v / 100) * supply;
    else if (p.kind === 'temperature' && n >= 0) out.volts[n] = 0.5 + v * 0.01;
    else if (p.kind === 'distance') {
      const trig = pinNumber(board, p.pins.trig ?? ''), echo = pinNumber(board, p.pins.echo ?? '');
      if (trig >= 0 && echo >= 0) out.sonar.push({ trig, echo, mm: Math.round(v * 10) });
    } else if (p.kind === 'display') out.display ||= onI2c(p);
    else if (p.kind === 'oled') out.oled ||= onI2c(p);
    else if (p.kind === 'motion' && onI2c(p)) out.motion = { forward: v, side: bench[`${p.id}/side`] ?? 0, turn: bench[`${p.id}/turn`] ?? 0 };
    else if (p.kind === 'strip' && n >= 0) out.strips.push({ pin: n, lights: lightsOn(p) });
  }
  // A joined-up analogue pin also reads as on or off.
  for (const [n, volts] of Object.entries(out.volts)) out.levels[Number(n)] = volts > supply / 2 ? 1 : 0;
  return out;
}

export interface Doing {
  /** 0 to 1. */
  bright?: number;
  /** Notes a second, 0 when quiet. */
  hz?: number;
  /** Degrees, or null when nothing tells it where to go. */
  angle?: number | null;
}

export function partDoing(p: Part, pins: Pins, board: Board): Doing {
  const s = pins[pinNumber(board, p.pins.signal ?? '')];
  if (p.kind === 'led') return { bright: s ? s.duty : 0 };
  if (p.kind === 'buzzer') return { hz: s && s.freq >= 20 && s.duty > 0.01 && s.duty < 0.99 ? Math.round(s.freq) : 0 };
  if (p.kind === 'servo') {
    if (!s || s.freq < 40 || s.freq > 60) return { angle: null };
    const us = (s.duty / s.freq) * 1e6;
    return { angle: us < 400 || us > 2600 ? null : Math.round(Math.max(0, Math.min(180, ((us - 544) / (2400 - 544)) * 180))) };
  }
  return {};
}

/** How bright the light on the board is, 0 to 1. */
export function ownLight(board: Board, pins: Pins): number {
  const { n, low } = BOARDS[board].led;
  const p: PinState | undefined = pins[n];
  return p ? (low ? 1 - p.duty : p.duty) : 0;
}

/** Original ESP32 pins that can stand in for another board's. The first list can read analogue sensors. */
const ANALOGUE = [32, 33, 34, 35, 36, 39], PLAIN = [4, 5, 13, 14, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 15];
/** Which simulator pin plays each pin of the project's board, or null when they are the same. The core checks this again. */
export function standInPins(board: Board, parts: Part[]): Record<number, number> | null {
  if (board !== 'xiao' && board !== 'c3') return null;
  const analogue = new Set(parts.filter((p) => ['dial', 'light', 'temperature'].includes(p.kind)).map((p) => pinNumber(board, p.pins.signal ?? '')));
  const { led, pins } = BOARDS[board];
  const a = [...ANALOGUE], b = [...PLAIN], out: Record<number, number> = {};
  for (const n of new Set([...pins.map((p) => p.n), led.n])) out[n] = n === led.n ? 2 : (analogue.has(n) && a.shift()) || b.shift()!;
  return out;
}
const swap = <T>(o: Record<number, T>, to: Record<number, number>) => Object.fromEntries(Object.entries(o).map(([n, v]) => [to[Number(n)] ?? n, v])) as Record<number, T>;
export const moveInputs = (i: Inputs, to: Record<number, number> | null): Inputs =>
  to ? { ...i, levels: swap(i.levels, to), volts: swap(i.volts, to), sonar: i.sonar.map((s) => ({ ...s, trig: to[s.trig] ?? s.trig, echo: to[s.echo] ?? s.echo })) } : i;

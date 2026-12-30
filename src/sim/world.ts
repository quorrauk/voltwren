// Turns the parts on the bench into electrical inputs, and pin outputs back into what the parts do.
import { BOARDS, pinNumber } from '../model/boards';
import { kindOf } from '../model/parts';
import type { Board, Part } from '../model/types';
import type { Inputs, Pins } from './types';

/** What the person has set on the bench: part id to value. A pressed button is 1. */
export type Bench = Record<string, number>;

export const startValue = (p: Part): number => {
  const i = kindOf(p.kind).input;
  return i && i !== 'press' ? i.start : 0;
};

export function toInputs(parts: Part[], bench: Bench, board: Board): Inputs {
  const out: Inputs = { levels: {}, volts: {}, sonar: [], display: false };
  const supply = BOARDS[board].volts;
  for (const p of parts) {
    const v = bench[p.id] ?? startValue(p);
    const n = pinNumber(board, p.pins.signal ?? '');
    if (p.kind === 'button' && n >= 0 && v === 1) out.levels[n] = 0; // it joins the pin to GND
    else if ((p.kind === 'dial' || p.kind === 'light') && n >= 0) out.volts[n] = (v / 100) * supply;
    else if (p.kind === 'temperature' && n >= 0) out.volts[n] = 0.5 + v * 0.01;
    else if (p.kind === 'distance') {
      const trig = pinNumber(board, p.pins.trig ?? ''), echo = pinNumber(board, p.pins.echo ?? '');
      if (trig >= 0 && echo >= 0) out.sonar.push({ trig, echo, mm: Math.round(v * 10) });
    } else if (p.kind === 'display') out.display = p.pins.sda === BOARDS[board].i2c.sda && p.pins.scl === BOARDS[board].i2c.scl;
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

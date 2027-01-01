// A recording of the last minute in the simulator, so the person can go back to the moment something happened.
import type { Pins, Shown } from '../sim/types';
import { partDoing, startValue, type Bench } from '../sim/world';
import { kindOf } from './parts';
import type { Strain } from './sums';
import type { Part, Project } from './types';

export interface Frame { ms: number; pins: Pins; shown: Shown; bench: Bench; strain: Strain[]; /** The last whole line it had printed. */ said: string; /** Set on the last frame, if the program stopped with an error. */ stopped?: string }
const LONGEST = 60_000, MOST = 4000;

export class Tape {
  frames: Frame[] = [];
  clear() { this.frames = []; }
  add(f: Frame) {
    this.frames.push(f);
    // Cutting in lumps keeps this quick.
    if (this.frames.length > MOST || f.ms - this.frames[0]!.ms > LONGEST * 1.1) {
      const from = Math.max(this.frames.length - MOST * 0.9, this.frames.findIndex((x) => x.ms >= f.ms - LONGEST));
      this.frames = this.frames.slice(Math.max(0, Math.floor(from)));
    }
  }
  /** The next moment something changed, going forwards or backwards from `at`. */
  change(at: number, way: 1 | -1, p: Project): number | null {
    // Many programs print all the time, so a new line only counts when no part changed.
    let printed: number | null = null;
    for (let i = way === 1 ? at + 1 : at - 1; i > 0 && i < this.frames.length; i += way) {
      const was = this.frames[i - 1]!, now = this.frames[i]!;
      if (changes(p, { ...was, said: now.said }, now).length) return i;
      if (was.said !== now.said) printed ??= i;
    }
    return printed;
  }
}

const words = (x: Part, p: Project, f: Frame): string => {
  const board = p.meta.board, v = f.bench[x.id] ?? startValue(x), d = partDoing(x, f.pins, board), input = kindOf(x.kind).input;
  if (x.kind === 'led') {
    if (f.strain.some((s) => s.part === x.id && s.level === 'burnt')) return 'burnt out';
    const b = d.bright ?? 0;
    return b < 0.02 ? 'off' : b > 0.98 ? 'on' : `${Math.round(b * 10) * 10}% bright`;
  }
  if (x.kind === 'buzzer') return d.hz ? `playing ${d.hz} waves a second` : 'quiet';
  if (x.kind === 'servo') return d.angle === null || d.angle === undefined ? 'waiting' : `at ${Math.round(d.angle / 5) * 5} degrees`;
  if (x.kind === 'display') return f.shown.display ? `showing "${f.shown.display.map((t) => t.trim()).filter(Boolean).join(' / ')}"` : 'blank';
  if (input === 'press') return v ? 'pressed' : 'let go';
  return input ? `set to ${v} ${input.unit}` : '';
};
/** What is different between two moments, in words. */
export function changes(p: Project, a: Frame, b: Frame): string[] {
  const out: string[] = [];
  // Most frames share everything with the one before, so look only when they don't.
  if (a.pins !== b.pins || a.bench !== b.bench || a.strain !== b.strain || a.shown !== b.shown) {
    for (const x of p.wiring.parts) { const now = words(x, p, b); if (now && now !== words(x, p, a)) out.push(`${x.name}: ${now}`); }
    for (const s of b.strain) if (s.level === 'hot' && !a.strain.some((q) => q.text === s.text)) out.push(s.text);
  }
  if (b.said !== a.said) out.push(`It printed: ${b.said.slice(0, 80)}`);
  if (b.stopped) out.push(`The program stopped: ${b.stopped}`);
  return out;
}

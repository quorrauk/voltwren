// Plans a project on a breadboard, one thing at a time: where each leg goes, and each wire.
import { BOARDS } from './boards';
import { connections } from './diagram';
import { kindOf, partVolts } from './parts';
import { goodOhms, ledOhms, ohmsText } from './sums';
import type { Board, Part, Wiring } from './types';

/** "-" and "+" are the long rails at the top. "=" is the red rail at the bottom, for a second voltage. */
export type Row = '-' | '+' | 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | '=';
export type End = { col: number; row: Row } | { pin: string } | { part: string; leg: number };
export type Item =
  | { t: 'wire'; from: End; to: End; colour: string }
  | { t: 'resistor'; from: End; to: End; ohms: string }
  | { t: 'part'; part: Part; legs: End[] };
export interface BuildStep { say: string; tip?: string; part?: string; item: Item }
export interface Plan {
  steps: BuildStep[];
  cols: 30 | 63;
  /** Parts that sit beside the breadboard, joined by their own wires. */
  loose: { part: Part; legs: string[] }[];
  /** Parts that don't fit. */
  left: string[];
}

const SIGNAL = ['blue', 'green', 'yellow', 'white', 'orange', 'purple'];
const hole = (col: number, row: Row): End => ({ col, row });
/** A leg's name in a sentence. */
export function endName(e: End): string {
  if ('pin' in e) return /^\d/.test(e.pin) ? `pin ${e.pin}` : e.pin;
  if ('part' in e) return '';
  return e.row === '-' ? 'the blue − rail' : e.row === '+' ? 'the red + rail' : e.row === '=' ? 'the red + rail at the bottom' : `hole ${e.row}${e.col}`;
}
/** Parts whose legs push straight in. Everything else has wires or a row of named pins. */
const WIDTH: Record<string, number> = { led: 7, button: 4, dial: 6, light: 9, temperature: 4, buzzer: 5 };

export function plan(w: Wiring, board: Board): Plan {
  const parts = w.parts.filter((p) => kindOf(p.kind).terminals.every((t) => p.pins[t.key]));
  const steps: BuildStep[] = [], loose: Plan['loose'] = [], left: string[] = [];
  let next = 3;
  // What each part needs from the rails and pins, before anything is placed.
  const fits = new Set<string>();
  const want = new Map<string, number>();
  for (const p of parts) for (const c of connections(p, board)) want.set(c.to, (want.get(c.to) ?? 0) + 1);
  const shared = [...want].filter(([to, n]) => n > 1 && !['GND', '5V', '3V3'].includes(to)).map(([to]) => to);
  let room = 63 - next - shared.length * 2;
  for (const p of parts) {
    const width = WIDTH[p.kind] ?? 0;
    if (width > room) { left.push(p.name); continue; }
    room -= width;
    fits.add(p.id);
  }
  const all = parts.filter((p) => fits.has(p.id));
  const supplies = ['5V', '3V3'].filter((v) => all.some((p) => connections(p, board).some((c) => c.to === v)));
  const rail = (v: string): Row => (supplies.indexOf(v) === 1 ? '=' : '+');
  const used = new Map<string, number>();
  let far = 0, tint = 0;
  const wire = (from: End, to: End, colour: string, part?: Part, leg?: string, tip?: string) => {
    const a = leg ? `${part!.name}'s ${leg}` : endName(from);
    steps.push({ say: `Run a ${colour} wire from ${a} to ${endName(to)}.`, tip, part: part?.id, item: { t: 'wire', from, to, colour } });
  };
  if (all.length) wire({ pin: 'GND' }, hole(1, '-'), 'black', undefined, undefined, 'Every hole along a rail is joined. This makes the whole blue rail GND.');
  for (const v of supplies) wire({ pin: v }, hole(1, rail(v)), 'red', undefined, undefined, `This makes ${supplies.length > 1 ? `that red rail ${v === '5V' ? '5 V' : '3.3 V'}. Don't mix the two red rails up` : `the red rail ${v === '5V' ? '5 V' : '3.3 V'}`}.`);
  // A pin that several parts share gets its own column, because a board's pin holds one wire.
  const share = new Map<string, { col: number; n: number }>();
  for (const pin of shared) {
    if (!all.some((p) => Object.values(p.pins).includes(pin))) continue;
    share.set(pin, { col: next, n: 1 });
    wire({ pin }, hole(next, 'a'), SIGNAL[tint++ % SIGNAL.length]!, undefined, undefined, `Several parts use ${endName({ pin })}. The five holes in this column are joined, so they can share it.`);
    next += 2;
  }
  /** Where a wire for this pin or rail ends. */
  const goal = (to: string, near: number): End => {
    if (to === 'GND') return hole(near, '-');
    if (to === '5V' || to === '3V3') return hole(near, rail(to));
    const s = share.get(to);
    return s ? hole(s.col, 'abcde'[Math.min(4, s.n++)] as Row) : { pin: to };
  };
  const tintOf = (to: string) => (to === 'GND' ? 'black' : to === '5V' || to === '3V3' ? 'red' : SIGNAL[tint++ % SIGNAL.length]!);

  for (const p of all) {
    const c = next, list = connections(p, board), to = (i: number) => list[i]!.to;
    const join = (i: number, col: number, tip?: string) => {
      const g = goal(to(i), col);
      // A wire from a board pin reads better starting at the board.
      if ('pin' in g) wire(g, hole(col, 'a'), tintOf(to(i)), undefined, undefined, tip);
      else wire(hole(col, 'a'), g, tintOf(to(i)), undefined, undefined, tip);
      steps.at(-1)!.part = p.id;
      used.set(to(i), 1);
    };
    const put = (say: string, legs: End[], tip?: string) => steps.push({ say, tip, part: p.id, item: { t: 'part', part: p, legs } });
    const resist = (from: number, end: number, ohms: string, tip?: string) => steps.push({ say: `Push in a ${ohms} resistor, from hole c${from} to hole c${end}.`, tip, part: p.id, item: { t: 'resistor', from: hole(from, 'c'), to: hole(end, 'c'), ohms } });
    next += WIDTH[p.kind] ?? 0;
    if (p.kind === 'led') {
      const ohms = ledOhms(p) || goodOhms(p, board);
      put(`Push in ${p.name}: long leg in hole e${c + 4}, short leg in hole e${c + 5}.`, [hole(c + 4, 'e'), hole(c + 5, 'e')], 'If the legs are the same length, the flat side of the plastic is the short leg.');
      resist(c, c + 4, ohmsText(ohms), 'A resistor works either way round.');
      join(0, c);
      join(1, c + 5);
    } else if (p.kind === 'button') {
      put(`Push in ${p.name} across the middle gap, with its legs in columns ${c} and ${c + 2}.`, [hole(c, 'e'), hole(c + 2, 'e'), hole(c, 'f'), hole(c + 2, 'f')], 'It only sits flat one way round. If it won\'t go in, turn it a quarter turn.');
      join(0, c);
      join(1, c + 2);
    } else if (p.kind === 'dial') {
      put(`Push in ${p.name}, with its three legs in holes e${c}, e${c + 2} and e${c + 4}.`, [hole(c, 'e'), hole(c + 2, 'e'), hole(c + 4, 'e')], 'If yours has legs closer together, use three holes side by side and move the wires to match.');
      join(1, c);
      join(0, c + 2, 'This is the middle leg. It carries the reading.');
      join(2, c + 4);
    } else if (p.kind === 'light') {
      put(`Push in ${p.name}: one leg in hole e${c}, the other in hole e${c + 3}.`, [hole(c, 'e'), hole(c + 3, 'e')], 'It works either way round.');
      resist(c + 3, c + 7, '10 kΩ');
      join(1, c);
      join(0, c + 3, 'This is where the sensor and the resistor meet.');
      join(2, c + 7);
    } else if (p.kind === 'temperature') {
      put(`Push in ${p.name}, flat side facing you, with its legs in holes e${c}, e${c + 1} and e${c + 2}.`, [hole(c, 'e'), hole(c + 1, 'e'), hole(c + 2, 'e')], 'Check this twice. The wrong way round, it gets hot enough to burn you.');
      join(1, c);
      join(0, c + 1);
      join(2, c + 2);
    } else if (p.kind === 'buzzer') {
      put(`Push in ${p.name}: + leg in hole e${c}, − leg in hole e${c + 3}.`, [hole(c, 'e'), hole(c + 3, 'e')], 'The + is marked on top. If the legs don\'t line up, use the nearest holes and move the wires to match.');
      join(0, c);
      join(1, c + 3);
    } else {
      loose.push({ part: p, legs: list.map((x) => x.label) });
      steps.push({ say: `Put ${p.name} beside the breadboard.`, tip: partVolts(p, board) === 12 ? 'It needs its own 12 V supply. Never join that to the board or to a red rail. Only join the GNDs.' : 'Go by the names printed on your part. Makers put the pins in different orders.', part: p.id, item: { t: 'part', part: p, legs: [] } });
      list.forEach((x, i) => wire({ part: p.id, leg: i }, goal(x.to, 30 - (far++ % 27)), tintOf(x.to), p, /wire|leg/.test(x.label) ? x.label : `${x.label} pin`));
    }
  }
  return { steps, cols: next > 30 ? 63 : 30, loose, left: [...left, ...w.parts.filter((p) => !parts.includes(p)).map((p) => `${p.name} (no pin chosen)`)] };
}
export const boardSides = (b: Board) => ({ left: BOARDS[b].left, right: BOARDS[b].right });

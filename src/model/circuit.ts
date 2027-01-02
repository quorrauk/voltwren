// Circuits made only of parts, with no board and no code. Parts sit on a grid of dots, and legs on the same dot join.
export interface Item {
  id: string; kind: string; x: number; y: number;
  /** Quarter turns clockwise. */
  turn: number;
  /** Ohms, farads or volts, for the parts that come in sizes. */
  value?: number;
  /** The colour of an LED. */
  colour?: string;
  /** How many dots a wire goes along. */
  len?: number;
}
export interface Circuit { name: string; snap: boolean; items: Item[] }

/** How a part behaves. Several parts, such as a snap resistor and an ordinary one, can share a model. */
export type Model = 'wire' | 'battery' | 'switch' | 'button' | 'touch' | 'changeover' | 'resistor' | 'pot' | 'ldr' | 'cap' | 'diode' | 'led' | 'npn' | 'pnp' | 'relay' | 'motor' | 'lamp' | 'buzzer' | 'speaker' | 'fuse' | '555';
export interface CircuitKind {
  kind: string; model: Model; name: string; what: string;
  /** Where the legs are, before turning. */
  pads: [number, number][];
  legs: string[];
  /** The first letters of its label, such as R for R1. */
  letter: string;
  sizes?: number[]; start?: number; unit?: 'Ω' | 'F' | 'V' | 'A';
  colour?: string;
  /** What is printed on a snap piece. */
  code?: string;
}
const TWO: [number, number][] = [[0, 0], [2, 0]];
const ends = ['one leg', 'the other leg'], plus = ['+', '−'];
const k = (kind: string, model: Model, letter: string, name: string, what: string, more: Partial<CircuitKind> = {}): CircuitKind => ({ kind, model, letter, name, what, pads: TWO, legs: ends, ...more });

export const PARTS: CircuitKind[] = [
  k('battery', 'battery', 'B', 'Battery', 'Pushes current round the circuit, out of + and back to −.', { legs: plus, sizes: [1.5, 3, 4.5, 5, 6, 9, 12], start: 9, unit: 'V' }),
  k('resistor', 'resistor', 'R', 'Resistor', 'Lets less current through. More ohms means less current.', { sizes: [10, 15, 47, 100, 150, 220, 330, 470, 680, 1e3, 1500, 2200, 3300, 4700, 6800, 1e4, 22e3, 33e3, 47e3, 1e5, 22e4, 33e4, 47e4, 1e6], start: 470, unit: 'Ω' }),
  k('led', 'led', 'D', 'LED', 'Lights up when current goes in at its long leg. It needs a resistor, or it burns out.', { legs: ['long leg (+)', 'short leg (−)'], colour: 'red' }),
  k('button', 'button', 'S', 'Push button', 'Joins its two legs while you hold it.'),
  k('switch', 'switch', 'S', 'On/off switch', 'Joins its two legs until you turn it off.'),
  k('changeover', 'changeover', 'S', 'Slide switch', 'Joins its middle leg to one side or the other.', { pads: [[0, 1], [2, 0], [2, 2]], legs: ['middle leg', 'side A', 'side B'] }),
  k('cap', 'cap', 'C', 'Capacitor', 'Stores a little charge. It fills up, then it blocks steady current.', { legs: ['+ (long leg)', '− (stripe)'], sizes: [1e-8, 4.7e-8, 1e-7, 4.7e-7, 1e-6, 4.7e-6, 1e-5, 4.7e-5, 1e-4, 2.2e-4, 4.7e-4, 1e-3], start: 1e-4, unit: 'F' }),
  k('pot', 'pot', 'RV', 'Potentiometer', 'A resistor with a third leg that slides along it as you turn it.', { pads: [[0, 0], [1, 1], [2, 0]], legs: ['one end', 'middle leg', 'the other end'], sizes: [1e3, 1e4, 1e5, 5e5], start: 1e4, unit: 'Ω' }),
  k('ldr', 'ldr', 'R', 'Light sensor', 'A resistor that drops when light falls on it.'),
  k('diode', 'diode', 'D', 'Diode', 'Lets current through one way only, towards its stripe.', { legs: ['plain end', 'stripe end'] }),
  k('npn', 'npn', 'Q', 'NPN transistor', 'A small current into the base lets a big one through, from collector to emitter.', { pads: [[0, 1], [2, 0], [2, 2]], legs: ['base', 'collector', 'emitter'] }),
  k('pnp', 'pnp', 'Q', 'PNP transistor', 'A small current out of the base lets a big one through, from emitter to collector.', { pads: [[0, 1], [2, 2], [2, 0]], legs: ['base', 'collector', 'emitter'] }),
  k('555', '555', 'U', '555 timer chip', 'Switches its output when a capacitor reaches one third or two thirds of the supply. Makes pulses, flashes and notes.', { pads: [[0, 0], [0, 1], [0, 2], [0, 3], [3, 3], [3, 2], [3, 1], [3, 0]], legs: ['1 ground', '2 trigger', '3 output', '4 reset', '5 control', '6 threshold', '7 discharge', '8 supply'] }),
  k('relay', 'relay', 'K', 'Relay, 9 V', 'A coil that pulls a switch over. One circuit can work another.', { pads: [[0, 0], [0, 2], [2, 1], [4, 0], [4, 2]], legs: ['coil', 'coil', 'middle contact', 'resting contact', 'working contact'] }),
  k('speaker', 'speaker', 'LS', 'Speaker', 'Turns a changing voltage into sound.'),
  k('buzzer', 'buzzer', 'BZ', 'Buzzer', 'Makes its own note when it gets 3 V or more.', { legs: plus }),
  k('lamp', 'lamp', 'L', 'Bulb, 6 V', 'A thin wire that glows when it gets hot.'),
  k('motor', 'motor', 'M', 'Motor', 'Spins. Swap its legs to spin it the other way.', { legs: plus }),
  k('fuse', 'fuse', 'F', 'Fuse', 'Melts and breaks the circuit if too much current goes through it.', { sizes: [0.5, 1, 3], start: 1, unit: 'A' }),
];
const s = (code: string, model: Model, name: string, what: string, more: Partial<CircuitKind> = {}) => k(`snap-${code.toLowerCase()}`, model, code, name, what, { code, ...more });
const TRI: [number, number][] = [[1, 1], [0, 0], [2, 0]];
/** The pieces of a snap-on kit that have no chip inside. */
export const SNAPS: CircuitKind[] = [
  s('B1', 'battery', 'Battery holder, 3 V', 'Two AA batteries. Use two holders in a row for 6 V.', { legs: plus, start: 3, unit: 'V' }),
  s('S1', 'switch', 'Slide switch', 'Stays on until you turn it off.'),
  s('S2', 'button', 'Press switch', 'On while you hold it.'),
  s('TP', 'touch', 'Touch plate', 'Your finger joins the two sides, but only a tiny current gets through skin.'),
  s('L2', 'lamp', 'Lamp, 6 V', 'A bulb that takes half an amp at 6 V.'),
  s('M1', 'motor', 'Motor', 'Spins. Turn the piece round to spin it the other way.', { legs: plus }),
  s('D1', 'led', 'Red LED', 'Lights when current goes in at +. Give it a resistor.', { legs: plus, colour: 'red' }),
  s('D2', 'led', 'Green LED', 'Lights when current goes in at +. Give it a resistor.', { legs: plus, colour: 'green' }),
  s('R1', 'resistor', 'Resistor, 100 Ω', 'Lets less current through.', { start: 100 }),
  s('R2', 'resistor', 'Resistor, 1 kΩ', 'Lets less current through.', { start: 1e3 }),
  s('R3', 'resistor', 'Resistor, 5.1 kΩ', 'Lets less current through.', { start: 5100 }),
  s('R4', 'resistor', 'Resistor, 10 kΩ', 'Lets less current through.', { start: 1e4 }),
  s('R5', 'resistor', 'Resistor, 100 kΩ', 'Lets very little current through.', { start: 1e5 }),
  s('PR', 'ldr', 'Light sensor', 'Lets more current through in bright light.'),
  s('VR', 'pot', 'Variable resistor', 'Slide it to change the resistance.', { pads: [[0, 0], [1, 1], [2, 0]], legs: ['one end', 'middle', 'the other end'], start: 5e4 }),
  s('Q2', 'npn', 'NPN transistor', 'A little current into the base lets a lot through.', { pads: TRI, legs: ['base', 'collector', 'emitter'] }),
  s('Q1', 'pnp', 'PNP transistor', 'A little current out of the base lets a lot through.', { pads: TRI, legs: ['base', 'collector', 'emitter'] }),
  s('D3', 'diode', 'Diode', 'Lets current through one way only.', { legs: plus }),
  s('C1', 'cap', 'Capacitor, 0.02 µF', 'Stores a tiny charge.', { start: 2e-8 }),
  s('C2', 'cap', 'Capacitor, 0.1 µF', 'Stores a tiny charge.', { start: 1e-7 }),
  s('C3', 'cap', 'Capacitor, 10 µF', 'Stores a little charge.', { legs: plus, start: 1e-5 }),
  s('C4', 'cap', 'Capacitor, 100 µF', 'Stores charge. Good for short delays.', { legs: plus, start: 1e-4 }),
  s('C5', 'cap', 'Capacitor, 470 µF', 'Stores more charge. Good for longer delays.', { legs: plus, start: 4.7e-4 }),
  s('SP', 'speaker', 'Loudspeaker', 'Turns a changing voltage into sound.'),
  s('BZ', 'buzzer', 'Buzzer', 'Makes its own note when it gets enough voltage.', { legs: plus }),
];
const WIRE: CircuitKind = k('wire', 'wire', 'W', 'Wire', 'Joins the dots at its ends.');
const ALL = new Map([WIRE, ...PARTS, ...SNAPS].map((x) => [x.kind, x]));
export const circuitKind = (kind: string) => ALL.get(kind);
export const modelOf = (i: Item): Model => ALL.get(i.kind)!.model;
export const valueOf = (i: Item) => i.value ?? ALL.get(i.kind)!.start ?? 0;
/** A capacitor of 1 µF or more has a + and a − side. */
export const hasSides = (i: Item) => modelOf(i) === 'cap' && valueOf(i) >= 1e-6;

/** The grid: how many dots across and down. */
export const SIZE = { parts: [25, 15], snap: [13, 9] } as const;
const turned = ([x, y]: [number, number], t: number): [number, number] => (t === 1 ? [-y, x] : t === 2 ? [-x, -y] : t === 3 ? [y, -x] : [x, y]);
export type Dot = [number, number];
export const key = (d: Dot) => `${d[0]},${d[1]}`;
/** The dots where an item's legs are. For a wire, its two ends. */
export function padsOf(i: Item): Dot[] {
  const pads: [number, number][] = i.kind === 'wire' ? [[0, 0], [i.len ?? 1, 0]] : ALL.get(i.kind)!.pads;
  return pads.map((p) => { const [x, y] = turned(p, i.turn); return [i.x + x, i.y + y]; });
}
/** Every dot along a wire. */
export function alongWire(i: Item): Dot[] {
  return Array.from({ length: (i.len ?? 1) + 1 }, (_, n) => { const [x, y] = turned([n, 0], i.turn); return [i.x + x, i.y + y] as Dot; });
}
export const fits = (i: Item, snap: boolean) => { const [w, h] = SIZE[snap ? 'snap' : 'parts']; return padsOf(i).every(([x, y]) => x >= 0 && y >= 0 && x < w && y < h); };

/** Which dots are joined. Ordinary wires that only cross don't join. Snap wires have a stud on every dot, so they do. */
export function joins(c: Circuit): (d: Dot) => string {
  const up = new Map<string, string>();
  const find = (a: string): string => { let r = a; while (up.has(r) && up.get(r) !== r) r = up.get(r)!; return r; };
  const ends = new Set(c.items.flatMap((i) => padsOf(i).map(key)));
  for (const w of c.items) {
    if (w.kind !== 'wire') continue;
    const line = alongWire(w).map(key).filter((d) => c.snap || ends.has(d));
    for (const d of line.slice(1)) { const a = find(line[0]!), b = find(d); if (a !== b) up.set(b, a); }
  }
  // A probe can touch a wire anywhere, not only at its ends.
  const over = new Map(c.items.filter((w) => w.kind === 'wire').flatMap((w) => alongWire(w).map(key).filter((d) => !c.snap && !ends.has(d)).map((d): [string, string] => [d, key([w.x, w.y])])));
  return (d) => find(over.get(key(d)) ?? key(d));
}

/** R1, R2, LED D1 and so on, in the order they were added. Snap pieces go by what is printed on them. */
export function labels(c: Circuit): Map<string, string> {
  const n: Record<string, number> = {}, out = new Map<string, string>();
  for (const i of c.items) {
    const kind = ALL.get(i.kind)!;
    if (i.kind === 'wire') { out.set(i.id, c.snap ? `wire ${(i.len ?? 1) + 1}` : 'wire'); continue; }
    const count = (n[kind.letter] = (n[kind.letter] ?? 0) + 1);
    out.set(i.id, kind.code ? (c.items.filter((x) => x.kind === i.kind).length > 1 ? `${kind.code} (number ${count})` : kind.code) : `${kind.letter}${count}`);
  }
  return out;
}

const neat = (v: number) => String(Number(v.toPrecision(3)));
/** A number the way people write it on a part: 4.7 kΩ, 100 µF, 12 mA. */
export function amount(v: number, unit: string): string {
  const a = Math.abs(v);
  if (unit === 'F') return a >= 1e-6 * 0.9999 ? `${neat(v * 1e6)} µF` : a >= 1e-9 ? `${neat(v * 1e9)} nF` : `${neat(v * 1e12)} pF`;
  if (a >= 999_500) return `${neat(v / 1e6)} M${unit}`;
  if (a >= 999.5) return `${neat(v / 1e3)} k${unit}`;
  if (a >= 0.9995 || a === 0 || unit === 'Ω') return `${neat(v)} ${unit}`;
  if (a >= 0.0009995) return `${neat(v * 1e3)} m${unit}`;
  return a < 1e-7 ? `0 ${unit}` : `${neat(v * 1e6)} µ${unit}`;
}
/** Reads "4.7k", "100 u" or "0.1uF". Gives null when it isn't a sensible size. */
export function readAmount(text: string, unit: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*([pnuµmkKM]?)\s*(?:ohms?|[ΩFVA])?\s*$/.exec(text);
  if (!m) return null;
  const by: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, '': unit === 'F' ? 1e-6 : 1 };
  const v = Number(m[1]) * by[m[2]!]!, [low, high] = unit === 'F' ? [1e-11, 0.1] : unit === 'Ω' ? [1, 1e7] : unit === 'V' ? [0.5, 24] : [0.05, 10];
  return v >= low && v <= high ? v : null;
}

/** Checks a circuit that came from a file. Anything odd is refused, not repaired. */
export function readCircuit(x: unknown): Circuit | null {
  const c = x as Circuit;
  if (!c || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 60 || typeof c.snap !== 'boolean' || !Array.isArray(c.items) || c.items.length > 200) return null;
  const whole = (n: unknown, low: number, high: number) => Number.isInteger(n) && (n as number) >= low && (n as number) <= high;
  const items: Item[] = [], ids = new Set<string>();
  for (const i of c.items) {
    const kind = i && ALL.get(i.kind);
    if (!kind || typeof i.id !== 'string' || !/^[a-z0-9]{1,12}$/.test(i.id) || ids.has(i.id) || !whole(i.x, 0, 99) || !whole(i.y, 0, 99) || !whole(i.turn, 0, 3)) return null;
    if (i.kind !== 'wire' && !!kind.code !== c.snap) return null;
    if (i.kind === 'wire' && !whole(i.len, 1, c.snap ? 6 : 30)) return null;
    if (i.value !== undefined && (kind.code || !kind.unit || readAmount(String(kind.unit === 'F' ? i.value * 1e6 : i.value), kind.unit) === null)) return null;
    if (i.colour !== undefined && !['red', 'yellow', 'green', 'blue', 'white'].includes(i.colour)) return null;
    ids.add(i.id);
    const clean: Item = { id: i.id, kind: i.kind, x: i.x, y: i.y, turn: i.turn };
    if (i.len !== undefined) clean.len = i.len;
    if (i.value !== undefined) clean.value = i.value;
    if (i.colour !== undefined) clean.colour = i.colour;
    if (!fits(clean, c.snap)) return null;
    items.push(clean);
  }
  return { name: c.name.trim(), snap: c.snap, items };
}

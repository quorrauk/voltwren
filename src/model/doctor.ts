// "Why isn't it working?": mistakes that build without a complaint, and what to look at on the real bench.
import { BOARDS } from './boards';
import { findPins, strip } from './code';
import { powerPin } from './parts';
import type { Project } from './types';

export interface Finding {
  /** Short name of what was checked. */
  what: string;
  /** null means Voltwren couldn't tell. */
  ok: boolean | null;
  say: string;
  /** What the button beside it does. */
  fix?: { label: string; go: 'wiring' | 'along' | 'upload' | 'speed' } | { label: string; line: number; file: string };
}

/** Where the bracket that opens at `at` closes, or -1. */
function closes(text: string, at: number): number {
  let deep = 0;
  for (let i = at; i < text.length; i++) {
    if (text[i] === '(') deep++;
    else if (text[i] === ')' && --deep === 0) return i;
  }
  return -1;
}

/** Mistakes the compiler lets through. */
export function traps(p: Pick<Project, 'files' | 'meta'>): { file: string; line: number; say: string }[] {
  if (p.meta.lang !== 'cpp') return [];
  const out: { file: string; line: number; say: string }[] = [];
  const all = Object.entries(p.files).filter(([f]) => /\.(ino|cpp)$/.test(f)).map(([f, t]) => [f, strip(t, 'cpp')] as const);
  const whole = Object.entries(p.files).filter(([f]) => /\.(ino|cpp|h)$/.test(f)).map(([, t]) => strip(t, 'cpp')).join('\n');
  for (const [file, text] of all) {
    const add = (at: number, say: string) => out.push({ file, line: text.slice(0, at).split('\n').length, say });
    for (const m of text.matchAll(/\b(if|while)\s*\(\s*!?\w+(?:\s*\[[^\]]*\])?\s*=(?!=)/g)) add(m.index, `One = stores a value. To ask "is it the same?", use two: ==. This ${m[1]} changes the value instead of checking it.`);
    for (const m of text.matchAll(/\b(if|for)\s*\(/g)) {
      const end = closes(text, m.index + m[0].length - 1);
      if (end > 0 && /^[ \t]*;/.test(text.slice(end + 1))) add(m.index, `There is a ; straight after this ${m[1]} (…). It ends the ${m[1]} there, so the lines below ${m[1] === 'if' ? 'always run' : 'run only once'}. Take it out.`);
    }
    const print = /\bSerial\s*\.\s*print/.exec(text);
    if (print && !/\bSerial\s*\.\s*begin\s*\(/.test(whole)) add(print.index, 'Nothing will appear in the serial monitor until setup() has Serial.begin(115200);');
  }
  const uses = findPins(p), lineOf = (u: { file: string; line: number }) => strip(p.files[u.file] ?? '', 'cpp').split('\n')[u.line - 1] ?? '';
  const set = new Set(uses.filter((u) => /\bpinMode\b/.test(lineOf(u))).map((u) => u.pin)), told = new Set<string>();
  for (const u of uses) {
    if (u.how !== 'out' || told.has(u.pin) || !/\bdigitalWrite\b/.test(lineOf(u)) || set.has(u.pin)) continue;
    told.add(u.pin);
    out.push({ file: u.file, line: u.line, say: `Pin ${u.pin} is never set as an output, so it can't light anything properly. Add pinMode(…, OUTPUT); for it in setup().` });
  }
  // On and off again with nothing between is too quick to see.
  const loop = /\bvoid\s+loop\s*\(\s*(?:void)?\s*\)\s*\{/.exec(strip(p.files['main.ino'] ?? '', 'cpp'));
  if (loop) {
    const text = strip(p.files['main.ino']!, 'cpp'), body = text.slice(loop.index);
    const flips = /\bdigitalWrite\s*\(\s*(\w+)\s*,\s*(HIGH|LOW)\s*\)\s*;\s*digitalWrite\s*\(\s*\1\s*,\s*(?!\2)(HIGH|LOW)\s*\)/.exec(body);
    if (flips) out.push({ file: 'main.ino', line: text.slice(0, loop.index + flips.index).split('\n').length, say: 'This pin is set one way and then the other straight away. That is too fast to see. Put a delay(500); between the two lines.' });
  }
  // A missing Serial.begin() only hides what is printed, so it comes after the ones that stop things working.
  const last = (x: { say: string }) => (x.say.startsWith('Nothing will appear') ? 1 : 0);
  return out.sort((a, b) => last(a) - last(b) || a.line - b.line);
}

export interface Look { do: string; good: string; bad: string }
/** Things only the person can see, in the order most likely to find the fault. */
export function looks(p: Project): Look[] {
  const { board } = p.meta, V = BOARDS[board].volts, parts = p.wiring.parts, out: Look[] = [];
  if (!parts.length) return out;
  out.push({ do: 'Follow every black wire with your finger.', good: 'Each one ends at GND on the board.', bad: 'A part that isn\'t joined to GND does nothing at all. This is the most common mistake.' });
  const led = parts.find((x) => x.kind === 'led');
  if (led) out.push({ do: `Look at the legs of ${led.name}.`, good: `The long leg goes to pin ${led.pins.signal || '?'} through the resistor, and the short leg goes to GND.`, bad: 'An LED the wrong way round stays dark. It isn\'t harmed. Pull it out, turn it round and try again.' });
  out.push({ do: 'Look at the columns on your breadboard.', good: 'Legs and wires that should join are in the same column, on the same side of the middle gap.', bad: 'One column out is easy to miss. Count from the edge.' });
  const fed = parts.find((x) => powerPin(x, board));
  if (fed) { const v = powerPin(fed, board)!; out.push({ do: `Set your meter to 20 V DC. Put red on ${fed.name}'s power and black on GND.`, good: `It reads about ${v === '5V' ? '5' : '3.3'} V.`, bad: `If it reads 0, the wire to ${v} is loose or in the wrong column. If the board's own light is off too, try another USB cable.` }); }
  const out1 = parts.find((x) => x.kind === 'led' && x.pins.signal);
  if (out1) out.push({ do: `Put red on pin ${out1.pins.signal} and black on GND while the program runs.`, good: `It reads about ${V} V when the light should be on.`, bad: 'If it stays at 0, the program never turns that pin on. Check that you uploaded the newest version.' });
  const button = parts.find((x) => x.kind === 'button');
  if (button) out.push({ do: `Turn ${button.name} a quarter turn on the breadboard.`, good: 'It works after that.', bad: 'Two of a button\'s legs are always joined. The wrong way round, it is pressed all the time.' });
  if (parts.some((x) => ['display', 'oled', 'motion'].includes(x.kind))) out.push({ do: 'Swap the SDA and SCL wires.', good: 'The part wakes up.', bad: `Put them back: SDA goes to ${BOARDS[board].i2c.sda} and SCL goes to ${BOARDS[board].i2c.scl}. Then turn the small screw on the back of a text display, which sets how dark the letters are.` });
  return out;
}

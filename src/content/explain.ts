// "Explain this line": turns one line of code into plain sentences.
// It reads the line the way a compiler would, in small pieces, and says each piece in words.
// It only says what it knows. A call it has never heard of is named as that, with where to look.
import { BOARDS, pinName } from '../model/boards';
import { strip } from '../model/code';
import type { Board, Lang, Project } from '../model/types';

export interface Explained {
  /** Words in `backticks` are code. */
  lines: string[];
  /** What the person wrote after // or #. */
  note: string | null;
  /** False when part of it had to be left unexplained. */
  sure: boolean;
}

// ---- reading an expression

type Node =
  | { t: 'num' | 'text' | 'name'; v: string }
  | { t: 'call'; f: Node; args: Node[]; named: Record<string, Node> }
  | { t: 'dot'; of: Node; v: string }
  | { t: 'at'; of: Node; i: Node }
  | { t: 'un'; op: string; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'pick'; q: Node; a: Node; b: Node }
  | { t: 'list'; all: Node[] };

const TOKEN = /\s*(0[xX][\da-fA-F]+|0b[01]+|\d+\.?\d*(?:[eE][-+]?\d+)?[uUlLfF]*|\.\d+f?|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_]\w*|<<|>>|<=|>=|==|!=|&&|\|\||\/\/|\*\*|->|::|[-+*/%<>=!&|^~?:()[\]{},.])/y;
const LEVELS: string[][] = [['||', 'or'], ['&&', 'and'], ['|'], ['^'], ['&'], ['==', '!=', 'in', 'is'], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '//', '%'], ['**']];
const TYPES = /^(?:unsigned|signed|int|long|short|char|byte|float|double|bool|boolean|String|word|size_t|u?int(?:8|16|32|64)_t)$/;

function parse(text: string): Node | null {
  const all: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.trimEnd().length) { const m = TOKEN.exec(text); if (!m) return null; all.push(m[1]!); }
  let n = 0;
  const peek = () => all[n], eat = (x?: string) => { if (x !== undefined && all[n] !== x) throw new Error(x); return all[n++]!; };
  const list = (end: string) => { const out: Node[] = [], named: Record<string, Node> = {}; while (peek() !== end) { if (peek() === undefined) throw new Error('end'); if (/^[A-Za-z_]\w*$/.test(peek()!) && all[n + 1] === '=') { const k = eat(); eat(); named[k] = pick(); } else out.push(pick()); if (peek() === ',') eat(); else if (peek() !== end) throw new Error(','); } eat(end); return { out, named }; };
  const one = (): Node => {
    const x = eat();
    if (x === undefined) throw new Error('end');
    if (['!', '-', '~', '&', '*', '+', 'not'].includes(x)) return { t: 'un', op: x === 'not' ? '!' : x, a: one() };
    let it: Node;
    if (x === '(') {
      if (TYPES.test(peek() ?? '')) { const from = n; while (TYPES.test(peek() ?? '')) eat(); if (peek() === ')') { eat(); return one(); } n = from; }
      const { out } = list(')'); it = out.length === 1 ? out[0]! : { t: 'list', all: out };
    } else if (x === '{' || x === '[') it = { t: 'list', all: list(x === '{' ? '}' : ']').out };
    else if (/^[\d.]/.test(x)) it = { t: 'num', v: x.replace(/(?<!^0[xX].*)[uUlLfF]+$/, '') };
    else if (/^["']/.test(x)) it = { t: 'text', v: x };
    else if (/^[A-Za-z_]/.test(x)) it = { t: 'name', v: x };
    else throw new Error(x);
    for (;;) {
      if (peek() === '(') { eat(); const { out, named } = list(')'); it = { t: 'call', f: it, args: out, named }; }
      else if (peek() === '[') { eat(); const i = pick(); eat(']'); it = { t: 'at', of: it, i }; }
      else if (peek() === '.' || peek() === '->' || peek() === '::') { eat(); it = { t: 'dot', of: it, v: eat() }; }
      else return it;
    }
  };
  const level = (k: number): Node => {
    if (k === LEVELS.length) return one();
    let a = level(k + 1);
    while (LEVELS[k]!.includes(peek() ?? '')) { const op = eat(); a = { t: 'bin', op: op === 'and' ? '&&' : op === 'or' ? '||' : op === 'is' ? '==' : op, a, b: level(k + 1) }; }
    return a;
  };
  const pick = (): Node => { const q = level(0); if (peek() !== '?') return q; eat(); const a = pick(); eat(':'); return { t: 'pick', q, a, b: pick() }; };
  try { const it = pick(); return n === all.length ? it : null; } catch { return null; }
}

/** Splits at `mark`, but not inside brackets or quotes. */
function split(text: string, mark: string): string[] {
  const out: string[] = [];
  let deep = 0, quote = '', from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c; else if ('([{'.includes(c)) deep++; else if (')]}'.includes(c)) deep--; else if (c === mark && !deep) { out.push(text.slice(from, i)); from = i + 1; }
  }
  return [...out, text.slice(from)];
}

// ---- what the rest of the program says

interface Around {
  lang: Lang; board: Board; lines: string[]; at: number; wiring: Project['wiring'];
  /** Names that are given a value once: LIGHT is 13. */
  fixed: Map<string, string>;
  /** The program's own functions, and the line each starts on. */
  own: Map<string, { line: number; file: string }>;
  /** What kind of thing each object is: arm is a Servo. */
  kinds: Map<string, string>;
  /** Pins that read LOW when a button is pressed. */
  pulled: Set<string>;
  unsure: boolean;
}

function lookAround(files: Record<string, string>, file: string, lang: Lang, board: Board, wiring: Project['wiring'], at: number): Around {
  const fixed = new Map<string, string>(), own: Around['own'] = new Map(), kinds = new Map<string, string>(), pulled = new Set<string>();
  const code = Object.entries(files).filter(([n]) => (lang === 'python') === n.endsWith('.py'));
  for (const [name, text] of code) strip(text, lang, true).split('\n').forEach((l, i) => {
    let m;
    if (lang === 'cpp') {
      if ((m = /^\s*(?:static\s+)?(?:const|constexpr)\s+[\w ]+?\b(\w+)\s*=\s*(-?\w+)\s*;/.exec(l)) || (m = /^\s*#define\s+(\w+)\s+(-?\w+)\s*$/.exec(l))) fixed.set(m[1]!, m[2]!);
      if ((m = /^\s*(?:[\w:]+[\s*&]+)+(\w+)\s*\([^;]*\)\s*(?:const\s*)?(?:override\s*)?\{/.exec(l)) && !/^\s*(?:else|return|if|while|for|switch)\b/.test(l) && !['if', 'while', 'for', 'switch'].includes(m[1]!)) own.set(m[1]!, { line: i + 1, file: name });
      if ((m = /^\s*([A-Z]\w+)\s+(\w+)\s*(?:\([^)]*\))?\s*;/.exec(l))) kinds.set(m[2]!, m[1]!);
      if ((m = /pinMode\s*\(\s*(\w+)\s*,\s*INPUT_PULLUP/.exec(l))) pulled.add(m[1]!);
    } else {
      if ((m = /^([A-Z_][A-Z0-9_]*)\s*=\s*(-?\d\w*)\s*$/.exec(l))) fixed.set(m[1]!, m[2]!);
      if ((m = /^\s*def\s+(\w+)/.exec(l))) own.set(m[1]!, { line: i + 1, file: name });
      if ((m = /^\s*(\w+)\s*=\s*(?:\w+\.)?(PWM|ADC|Pin|I2C|NeoPixel|DHT11|DHT22|UART)\s*\(/.exec(l))) { kinds.set(m[1]!, m[2]!); if (/PULL_UP/.test(l)) pulled.add(m[1]!); }
    }
  });
  return { lang, board, wiring, lines: (files[file] ?? '').split('\n'), at, fixed, own, kinds, pulled, unsure: false };
}

// ---- saying it

const tick = (x: string) => `\`${x}\``;
const an = (x: string) => `${/^[aeiouAEIOU]/.test(x) ? 'an' : 'a'} ${tick(x)}`;
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const many = (n: string, one: string, more = `${one}s`) => `${n} ${n === '1' ? one : more}`;
const big = (s: string) => s.replace(/^[a-z]/, (c) => c.toUpperCase());

function write(n: Node): string {
  switch (n.t) {
    case 'num': case 'text': case 'name': return n.v;
    case 'call': return `${write(n.f)}(${[...n.args.map(write), ...Object.entries(n.named).map(([k, v]) => `${k}=${write(v)}`)].join(', ')})`;
    case 'dot': return `${write(n.of)}.${n.v}`;
    case 'at': return `${write(n.of)}[${write(n.i)}]`;
    case 'un': return n.op + write(n.a);
    case 'bin': { const in2 = (x: Node) => (x.t === 'bin' || x.t === 'pick' ? `(${write(x)})` : write(x)); return `${in2(n.a)} ${n.op} ${in2(n.b)}`; }
    case 'pick': return `${write(n.q)} ? ${write(n.a)} : ${write(n.b)}`;
    case 'list': return `{${n.all.map(write).join(', ')}}`;
  }
}
const isPin = (v: string) => /^(?:\d+|A\d+|D\d+|LED_BUILTIN)$/.test(v);
/** "pin 13 (your LED)" */
function pin(n: Node, a: Around): string {
  const raw = write(n), id = (a.fixed.get(raw) ?? raw).replace('LED_BUILTIN', String(BOARDS[a.board].led.n));
  if (!isPin(id)) return `the pin in ${tick(raw)}`;
  const pinId = /^\d+$/.test(id) ? pinName(a.board, Number(id)) : id, own = a.wiring.parts.find((p) => Object.values(p.pins).includes(pinId));
  return `pin ${pinId}${own ? ` (your ${own.name})` : raw !== id && /^[A-Z]/.test(raw) ? ` (${tick(raw)})` : ''}`;
}
const level = (n: Node) => { const v = write(n); return v === 'HIGH' || v === '1' || v === 'True' || v === 'true' ? 'on' : v === 'LOW' || v === '0' || v === 'False' || v === 'false' ? 'off' : null; };
const plainText = (n: Node) => (n.t === 'text' ? `"${n.v.slice(1, -1).replace(/\\n/g, ' (new line) ').replace(/\\(.)/g, '$1')}"` : null);

/** Times written in milliseconds or microseconds, in seconds when that is easier. */
function wait(n: Node, a: Around, unit: 'ms' | 'us' | 's'): string {
  const v = Number(a.fixed.get(write(n)) ?? write(n));
  if (!Number.isFinite(v) || n.t === 'bin') return `${say(n, a)} ${unit === 'ms' ? 'milliseconds' : unit === 'us' ? 'millionths of a second' : 'seconds'}`;
  const s = unit === 'ms' ? v / 1000 : unit === 'us' ? v / 1e6 : v;
  if (unit === 'us' && v < 1000) return many(String(v), 'millionth', 'millionths') + ' of a second';
  return s >= 1 ? many(String(+s.toFixed(2)), 'second') : s === 0.5 ? 'half a second' : s >= 0.1 ? `${+s.toFixed(3)} of a second` : `${many(String(+(s * 1000).toFixed(3)), 'thousandth', 'thousandths')} of a second`;
}

const MATHS: Record<string, string> = { '+': 'plus', '-': 'minus', '*': 'times', '/': 'divided by', '//': 'divided by', '**': 'to the power of' };
/** An expression as a value: "what pin 2 reads", "`count` plus 1". */
function say(n: Node, a: Around): string {
  switch (n.t) {
    case 'num': return /^0[xXbB]/.test(n.v) ? `${n.v} (${Number(n.v)})` : n.v;
    case 'text': return plainText(n)!;
    case 'name': {
      const named: Record<string, string> = { HIGH: 'HIGH (on)', LOW: 'LOW (off)', true: 'true', false: 'false', True: 'True', False: 'False', None: 'nothing' };
      if (named[n.v]) return named[n.v]!;
      const v = a.fixed.get(n.v);
      return v ? `${tick(n.v)} (${v})` : tick(n.v);
    }
    case 'dot': return tick(write(n));
    case 'at': return `item ${say(n.i, a)} of ${say(n.of, a)}`;
    case 'list': return n.all.length > 8 ? `a list of ${n.all.length} things` : `the list ${n.all.map((x) => say(x, a)).join(', ')}`;
    case 'un': return n.op === '!' ? `the opposite of ${say(n.a, a)}` : n.op === '-' ? n.a.t === 'num' ? `-${n.a.v}` : `minus ${say(n.a, a)}` : n.op === '~' ? `${say(n.a, a)} with every bit flipped` : n.op === '&' ? `${say(n.a, a)} itself, so it can be filled in` : say(n.a, a);
    case 'pick': return `${say(n.a, a)} if ${ask(n.q, a)}, or else ${say(n.b, a)}`;
    case 'bin': {
      const x = say(n.a, a), y = say(n.b, a);
      if (n.op === '-' && n.a.t === 'call' && /^(?:millis|ticks_ms)$/.test(write(n.a.f).replace(/^time\./, ''))) return `how long it is since ${y}, in thousandths of a second`;
      // Said in the order it is worked out, so no brackets are lost.
      const easy = (q: Node) => q.t !== 'bin' && q.t !== 'call' && q.t !== 'pick';
      if (MATHS[n.op]) return `${x}${easy(n.a) ? '' : ', then'} ${MATHS[n.op]} ${n.b.t === 'bin' ? `(${y})` : y}${n.op === '//' ? ' with the part after the point dropped' : ''}`;
      if (['|', '&', '^', '<<', '>>'].includes(n.op) && (n.a.t === 'bin' || n.b.t === 'bin')) return `the number that ${tick(write(n))} makes out of their bits`;
      if (n.op === '%') return n.a.t === 'text' ? `the text ${x}, with ${n.b.t === 'list' ? and(n.b.all.map((q) => say(q, a))) : y} put in the gaps` : `what is left over when ${x} is divided by ${y}`;
      if (n.op === '<<' || n.op === '>>') return `${x} with its bits moved ${y} places to the ${n.op === '<<' ? 'left' : 'right'}`;
      if (n.op === '|') return `the bits of ${x} and ${y} put together`;
      if (n.op === '&') return `only the bits that ${x} and ${y} share`;
      if (n.op === '^') return `the bits where ${x} and ${y} differ`;
      return `true if ${ask(n, a)}, and false if not`;
    }
    case 'call': return value(n, a);
  }
}

const ASK: Record<string, string> = { '==': 'is', '!=': 'is not', '<': 'is less than', '>': 'is more than', '<=': 'is no more than', '>=': 'is at least', in: 'is in' };
/** An expression as a question that is true or not: "pin 2 reads LOW". */
function ask(n: Node, a: Around): string {
  if (n.t === 'bin' && (n.op === '&&' || n.op === '||')) return `${ask(n.a, a)}, ${n.op === '&&' ? 'and' : 'or'} ${ask(n.b, a)}`;
  if (n.t === 'bin' && ASK[n.op]) {
    if (/endTransmission\(\)$/.test(write(n.a)) && write(n.b) === '0') return n.op === '==' ? 'the part answers' : 'the part doesn\'t answer';
    const read = reads(n.a, a), l = level(n.b);
    if (read && l && (n.op === '==' || n.op === '!=')) {
      const on = (l === 'on') === (n.op === '=='), pressed = read.pulled ? (on ? ', which means it is not pressed' : ', which means it is pressed') : '';
      return `${read.what} reads ${on ? 'HIGH' : 'LOW'}${pressed}`;
    }
    if (n.a.t === 'bin' && n.a.op === '-' && (n.op === '>' || n.op === '>=' || n.op === '<') && /millis\(\)|ticks_ms\(\)/.test(write(n.a.a))) return `${wait(n.b, a, 'ms')} ${n.op === '<' ? 'has not passed yet' : 'or more has passed'} since ${say(n.a.b, a)}`;
    return `${say(n.a, a)} ${ASK[n.op]} ${say(n.b, a)}`;
  }
  if (n.t === 'un' && n.op === '!') {
    if (n.a.t === 'call' && n.a.f.t === 'dot' && n.a.f.v === 'begin') return `${tick(write(n.a.f.of))} doesn't answer when it is started`;
    const r = reads(n.a, a);
    return r ? `${r.what} reads LOW${r.pulled ? ', which means it is pressed' : ''}` : `${say(n.a, a)} is not true`;
  }
  const r = reads(n, a);
  if (r) return `${r.what} reads HIGH${r.pulled ? ', which means it is not pressed' : ''}`;
  if (n.t === 'name' && /^(?:true|True|1)$/.test(n.v) || n.t === 'num' && n.v === '1') return 'always';
  if (n.t === 'call' && n.f.t === 'dot' && n.f.v === 'available') return `something has arrived on ${tick(write(n.f.of))}`;
  if (n.t === 'call' && n.f.t === 'dot' && n.f.v === 'begin') return `${tick(write(n.f.of))} answers when it is started`;
  return `${say(n, a)} is true${n.t === 'name' ? ' (or not zero)' : ''}`;
}
/** Is this asking a pin if it is on? */
function reads(n: Node, a: Around): { what: string; pulled: boolean } | null {
  if (n.t !== 'call') return null;
  if (n.f.t === 'name' && n.f.v === 'digitalRead' && n.args[0]) return { what: pin(n.args[0], a), pulled: a.pulled.has(write(n.args[0])) };
  if (n.f.t === 'dot' && n.f.v === 'value' && !n.args.length) return { what: tick(write(n.f.of)), pulled: a.pulled.has(write(n.f.of)) };
  return null;
}

/** What a call gives back. */
function value(n: Extract<Node, { t: 'call' }>, a: Around): string {
  const x = (i: number) => (n.args[i] ? say(n.args[i]!, a) : '…'), top = BOARDS[a.board].adcMax;
  const name = n.f.t === 'name' ? n.f.v : n.f.t === 'dot' ? n.f.v : '', of = n.f.t === 'dot' ? tick(write(n.f.of)) : '', bare = n.f.t === 'name' || (n.f.t === 'dot' && ['time', 'random', 'math', 'machine'].includes(write(n.f.of)));
  if (bare) switch (name) {
    case 'digitalRead': return `what ${n.args[0] ? pin(n.args[0], a) : 'a pin'} reads: HIGH or LOW`;
    case 'analogRead': return `the voltage on ${n.args[0] ? pin(n.args[0], a) : 'a pin'}, as a number from 0 to ${top}`;
    case 'analogReadMilliVolts': return `the voltage on ${n.args[0] ? pin(n.args[0], a) : 'a pin'}, in thousandths of a volt`;
    case 'millis': case 'ticks_ms': return 'the time since the board started, in thousandths of a second';
    case 'micros': case 'ticks_us': return 'the time since the board started, in millionths of a second';
    case 'ticks_diff': return `how long it is from ${x(1)} to ${x(0)}`;
    case 'map': return `${x(0)}, moved from the range ${x(1)} to ${x(2)} into the range ${x(3)} to ${x(4)}`;
    case 'constrain': return `${x(0)}, but never below ${x(1)} or above ${x(2)}`;
    case 'min': return `the smaller of ${and(n.args.map((q) => say(q, a)))}`;
    case 'max': return `the bigger of ${and(n.args.map((q) => say(q, a)))}`;
    case 'abs': case 'fabs': return `${x(0)} without its minus sign`;
    case 'round': return `${x(0)} rounded to the nearest whole number`;
    case 'sqrt': return `the square root of ${x(0)}`;
    case 'sin': case 'cos': case 'tan': case 'log': return `the ${{ sin: 'sine', cos: 'cosine', tan: 'tangent', log: 'natural logarithm' }[name]} of ${x(0)}`;
    case 'random': return n.args.length > 1 ? `a random whole number, from ${x(0)} up to just below ${x(1)}` : `a random whole number, from 0 up to just below ${x(0)}`;
    case 'randint': return `a random whole number from ${x(0)} to ${x(1)}`;
    case 'pulseIn': case 'time_pulse_us': return `how long ${name === 'pulseIn' && n.args[0] ? pin(n.args[0], a) : x(0)} stays ${level(n.args[1]!) === 'off' ? 'LOW' : 'HIGH'}, in millionths of a second${n.args[2] ? ` (0 if nothing comes within ${wait(n.args[2], a, 'us')})` : ''}`;
    case 'digitalPinToInterrupt': return n.args[0] ? pin(n.args[0], a) : 'a pin';
    case 'sizeof': case 'len': return `the size of ${x(0)}`;
    case 'int': return `${x(0)} as a whole number`;
    case 'float': return `${x(0)} as a number with a point`;
    case 'str': case 'String': case 'F': return name === 'F' ? x(0) : `${x(0)} as text`;
    case 'range': return n.args.length === 1 ? `the numbers from 0 up to just before ${x(0)}` : `the numbers from ${x(0)} up to just before ${x(1)}${n.args[2] ? `, in steps of ${x(2)}` : ''}`;
    case 'input': return `what the person types${n.args[0] ? `, after showing ${x(0)}` : ''}`;
    case 'Pin': { const how = n.args.slice(1).map(write).join(' '); return `${n.args[0] ? pin(n.args[0], a) : 'a pin'}${/OUT/.test(how) ? ', ready to send power' : /IN/.test(how) ? /PULL_UP/.test(how) ? ', ready to listen, and held HIGH until something pulls it down' : ', ready to listen' : ''}`; }
    case 'PWM': return `${x(0)}, switched on and off very fast so it can be part-way on${n.named.freq ? `. It switches ${say(n.named.freq, a)} times a second` : ''}`;
    case 'ADC': return `${x(0)}, ready to measure a voltage`;
    case 'NeoPixel': return `a colour strip on ${x(0)} with ${x(1)} lights`;
  }
  if (bare && a.own.has(name)) return `the answer from your own ${tick(`${name}()`)}${n.args.length ? `, given ${and(n.args.map((q) => say(q, a)))}` : ''}`;
  if (n.f.t === 'dot') switch (name) {
    case 'available': return `how many letters are waiting on ${of}`;
    case 'read': return a.kinds.get(write(n.f.of)) === 'ADC' ? `the voltage on ${of}, as a number from 0 to 4095` : of === '`Serial`' ? 'the next letter from the computer' : of === '`Wire`' ? 'the next number the part sent' : `a reading from ${of}`;
    case 'read_u16': return `the voltage on ${of}, as a number from 0 to 65535`;
    case 'read_uv': return `the voltage on ${of}, in millionths of a volt`;
    case 'value': return `what ${of} reads: 1 or 0`;
    case 'begin': return `whether ${of} starts, true or false`;
    case 'endTransmission': return 'the result of sending it. 0 means the part answered';
    case 'readStringUntil': return `the letters that arrive on ${of}, up to ${x(0)}`;
    case 'parseInt': case 'parseFloat': return `the next number that arrives on ${of}`;
    case 'numPixels': return `how many lights ${of} has`;
    case 'ColorHSV': return `the colour that is ${x(0)} steps round the rainbow. The whole way round is 65536 steps`;
    case 'Color': return `the colour with red ${x(0)}, green ${x(1)} and blue ${x(2)}`;
  }
  a.unsure = true;
  return `the answer from ${tick(`${write(n.f)}()`)}`;
}

/** A call on a line of its own: something the program does. */
function act(n: Node, a: Around): string[] {
  if (n.t !== 'call') return [`Works out ${say(n, a)}, but does nothing with it.`];
  const x = (i: number) => (n.args[i] ? say(n.args[i]!, a) : '…'), p = (i: number) => (n.args[i] ? pin(n.args[i]!, a) : 'a pin'), raw = (i: number) => (n.args[i] ? write(n.args[i]!) : '');
  const name = n.f.t === 'name' || n.f.t === 'dot' ? n.f.v : '', obj = n.f.t === 'dot' ? write(n.f.of) : '', of = tick(obj), kind = a.kinds.get(obj) ?? '';
  const colour = (l: string[]) => `red ${l[0]}, green ${l[1]} and blue ${l[2]}`;
  if (!obj || obj === 'time') {
    const own = a.own.get(name);
    if (own) return [`Runs your own set of steps called ${tick(name)}, which starts on line ${own.line}${own.file === 'main.ino' || own.file === 'main.py' ? '' : ` of ${own.file}`}.`, ...(n.args.length ? [`It gives it ${and(n.args.map((q) => say(q, a)))}.`] : [])];
    switch (name) {
      case 'pinMode': return raw(1) === 'OUTPUT' ? [`Sets ${p(0)} to send power.`] : raw(1) === 'INPUT_PULLUP' ? [`Sets ${p(0)} to listen.`, 'The board holds the pin HIGH, so it reads LOW when a button joins it to GND.'] : raw(1) === 'INPUT' ? [`Sets ${p(0)} to listen.`, 'Something outside the board has to make it HIGH or LOW.'] : [`Sets what ${p(0)} does.`];
      case 'digitalWrite': { const l = n.args[1] && level(n.args[1]); return [l ? `Turns ${l} ${p(0)}.` : `Turns ${p(0)} on or off, whichever ${x(1)} says.`]; }
      case 'analogWrite': { const v = Number(raw(1)); return [Number.isFinite(v) && raw(1) ? `Sets ${p(0)} to ${v} out of 255, which is ${Math.round((v / 255) * 100)}% on.` : `Sets how much ${p(0)} is on, from ${x(1)}. 0 is off and 255 is full.`]; }
      case 'ledcAttach': return [`Gets ${p(0)} ready to switch on and off ${x(1)} times a second, with ${2 ** Number(raw(2)) || x(2)} steps of brightness.`];
      case 'ledcWrite': return [`Sets how much of the time ${p(0)} is on: ${x(1)}.`];
      case 'delay': case 'sleep_ms': return [`Waits for ${wait(n.args[0]!, a, 'ms')}. Nothing else happens while it waits.`];
      case 'sleep': return [`Waits for ${wait(n.args[0]!, a, 's')}. Nothing else happens while it waits.`];
      case 'delayMicroseconds': case 'sleep_us': return [`Waits for ${wait(n.args[0]!, a, 'us')}.`];
      case 'tone': return [`Plays ${/^\d+$/.test(raw(1)) ? `a note of ${raw(1)} waves a second` : `the note in ${x(1)}`} on ${p(0)}${n.args[2] ? `, for ${wait(n.args[2], a, 'ms')}` : ', until something stops it'}.`];
      case 'noTone': return [`Stops the sound on ${p(0)}.`];
      case 'randomSeed': return [`Mixes up the random numbers, using ${x(0)}. Without this, they come out the same each time.`];
      case 'attachInterrupt': return [`Runs ${tick(raw(1))} the moment ${x(0)} changes, whatever else the program is doing.`];
      case 'print': return n.args.length ? [`Sends ${and(n.args.map((q) => say(q, a)))} to the computer, then starts a new line.`] : ['Sends an empty line to the computer.'];
      case 'yield': return ['Gives the board a moment for its own jobs, such as Wi-Fi.'];
    }
  } else if (obj === 'Serial' || obj === 'Serial1' || obj === 'Serial2') {
    const to = obj === 'Serial' ? 'the computer' : 'the other device';
    switch (name) {
      case 'begin': return [`Opens the line to ${to}, at ${x(0)} bits a second.`, ...(obj === 'Serial' ? ['The serial monitor has to use the same speed.'] : [])];
      case 'print': case 'println': case 'write': return [n.args.length ? `Sends ${x(0)}${n.args[1] && /^\d+$/.test(raw(1)) ? `, with ${many(raw(1), 'number')} after the point,` : ''} to ${to}${name === 'println' ? ', then starts a new line' : ' and stays on the same line'}.` : 'Starts a new line.', ...(name === 'print' && /:"$/.test(raw(0)) ? ['A name and a colon before a number make a line on the live graph.'] : [])];
      case 'printf': return [`Sends ${x(0)} to ${to}${n.args.length > 1 ? `, with ${and(n.args.slice(1).map((q) => say(q, a)))} put in the gaps` : ''}.`];
      case 'flush': return ['Waits until everything has been sent.'];
      case 'read': return ['Takes one letter and throws it away.'];
    }
  } else if (obj === 'Wire') {
    switch (name) {
      case 'begin': return ['Starts I2C, the two wires (SDA and SCL) that screens and sensors share.'];
      case 'beginTransmission': return [`Starts a message to the part whose address is ${x(0)}.`];
      case 'write': return [`Adds ${x(0)} to the message.`];
      case 'endTransmission': return [raw(0) === 'false' ? 'Sends the message, and keeps the line for what comes next.' : 'Sends the message.'];
      case 'requestFrom': return [`Asks the part at address ${x(0)} for ${x(1)} numbers.`];
    }
  } else if (kind === 'Servo') {
    if (name === 'attach') return [`Joins the servo ${of} to ${p(0)}.`];
    if (name === 'write') return [`Turns the servo ${of} to ${x(0)} degrees.`];
    if (name === 'detach') return [`Lets the servo ${of} go loose.`];
  } else if (kind === 'PWM') {
    if (name === 'duty_u16') return [raw(0) === '0' ? `Turns ${of} off.` : /^\d+$/.test(raw(0)) ? `Sets ${of} to ${Math.round((Number(raw(0)) / 65535) * 100)}% on.` : `Sets how much ${of} is on, from ${x(0)}. 0 is off and 65535 is full.`];
    if (name === 'freq') return [`Makes ${of} switch ${x(0)} times a second. On a buzzer, that is the note.`];
  } else if (/NeoPixel|FastLED/.test(kind)) {
    switch (name) {
      case 'begin': return [`Gets the colour strip ${of} ready.`];
      case 'show': case 'write': return [`Sends the colours to ${of}. Nothing on it changes until you do this.`];
      case 'clear': return [`Sets every light on ${of} to off. It shows at the next show().`];
      case 'setBrightness': return [`Sets how bright the whole strip ${of} is, from ${x(0)}. 255 is full.`];
      case 'setPixelColor': return [n.args.length > 3 ? `Gives light number ${x(0)} on ${of} a colour: ${colour([x(1), x(2), x(3)])}. Each goes up to 255, and the first light is number 0.` : `Gives light number ${x(0)} on ${of} the colour ${x(1)}. The first light is number 0.`];
      case 'fill': return [`Gives every light on ${of} the colour ${x(0)}.`];
      case 'rainbow': return [`Spreads a rainbow along ${of}. ${big(x(0))} says where it starts.`];
    }
  }
  const screen = /SSD1306|LiquidCrystal|TextDisplay|Display|GFX/.test(kind);
  if (kind || obj) switch (name) {
    case 'begin': case 'init': return [`Starts ${of}${kind ? `, your ${kind}` : ''}.`, ...(n.args.some((q) => /^0x/i.test(write(q))) ? [`${n.args.map(write).find((q) => /^0x/i.test(q))} is its address on the two shared wires.`] : [])];
    case 'on': return [`Turns ${of} on.`];
    case 'off': return [`Turns ${of} off.`];
    case 'toggle': return [`Turns ${of} on if it is off, and off if it is on.`];
    case 'value': return [n.args[0] && level(n.args[0]) ? `Turns ${of} ${level(n.args[0])}.` : `Turns ${of} on or off, whichever ${x(0)} says.`];
    case 'print': case 'println': if (screen || obj) return [`Writes ${x(0)}${n.args[1] && /^\d+$/.test(raw(1)) ? `, with ${many(raw(1), 'number')} after the point,` : ''} on ${of}.`]; break;
    case 'setCursor': return [kind === 'LiquidCrystal_I2C' ? `The next writing on ${of} starts ${x(0)} letters along, on line ${x(1)}. Counting starts at 0.` : `The next writing on ${of} starts ${x(0)} dots along and ${x(1)} dots down.`];
    case 'clear': case 'clearDisplay': return [`Wipes ${of}.`];
    case 'display': return [`Shows on ${of} what has been drawn. Nothing changes until you do this.`];
    case 'setTextSize': return [`Makes the letters on ${of} ${x(0)} times the smallest size.`];
    case 'setTextColor': return [`Picks the colour of the letters on ${of}. Without it, nothing shows.`];
    case 'backlight': return [`Turns on the light behind ${of}.`];
    case 'drawRect': case 'fillRect': return [`Draws ${name === 'fillRect' ? 'a filled-in' : 'an empty'} box on ${of}: ${x(0)} dots along, ${x(1)} down, ${x(2)} wide and ${x(3)} high.`];
    case 'drawLine': return [`Draws a line on ${of}, from ${x(0)}, ${x(1)} to ${x(2)}, ${x(3)}.`];
    case 'drawPixel': return [`Sets one dot on ${of}, ${x(0)} along and ${x(1)} down.`];
    case 'getEvent': return [`Takes a reading from ${of} and puts it in ${and(n.args.map((q) => tick(write(q).replace(/^&/, ''))))}.`];
    case 'measure': return [`Tells ${of} to take a reading.`];
    case 'append': return [`Adds ${x(0)} to the end of ${of}.`];
  }
  if (a.own.has(name)) { const o = a.own.get(name)!; return [`Tells ${of} to do its ${tick(name)} steps, which start on line ${o.line} of ${o.file}.`, ...(n.args.length ? [`It gives it ${and(n.args.map((q) => say(q, a)))}.`] : [])]; }
  a.unsure = true;
  return [obj ? `Tells ${of}${kind ? `, your ${kind},` : ''} to do ${tick(name)}${n.args.length ? `, with ${and(n.args.map((q) => say(q, a)))}` : ''}.` : `Runs ${tick(name)}${n.args.length ? `, with ${and(n.args.map((q) => say(q, a)))}` : ''}.`, `Voltwren doesn't know ${tick(name)}. ${kind ? `It comes from the ${kind} library, so look in that library's guide or examples.` : 'Check the spelling, including capitals. If it is right, it comes from a library.'}`];
}

const BOX: Record<string, string> = { int: 'a whole number', long: 'a big whole number', 'unsigned long': 'a big whole number that is never below 0', 'unsigned int': 'a whole number that is never below 0', float: 'a number with a point', double: 'a number with a point', bool: 'true or false', boolean: 'true or false', char: 'one letter', byte: 'a whole number from 0 to 255', uint8_t: 'a whole number from 0 to 255', int8_t: 'a whole number from -128 to 127', int16_t: 'a whole number from -32768 to 32767', uint16_t: 'a whole number from 0 to 65535', int32_t: 'a big whole number', uint32_t: 'a big whole number that is never below 0', String: 'some text', 'const char*': 'some text', 'char*': 'some text', size_t: 'a size', auto: 'a value' };

const FUNCTION = /^(?:explicit\s+|static\s+|inline\s+|virtual\s+|IRAM_ATTR\s+)*((?:const\s+)?[\w:]+(?:\s+(?:long|int|char))?\s*[*&]?)\s+(?:IRAM_ATTR\s+)?(\w+)\s*\((.*)\)\s*(?:const|override|\s)*\s*$/;
function header(type: string, name: string, args: string): string[] {
  if (name === 'setup' && type === 'void') return ['The steps between this { and its } run once, when the board gets power.'];
  if (name === 'loop' && type === 'void') return ['The steps between this { and its } run again and again, until the power goes off.'];
  const got = args.trim() && args.trim() !== 'void' ? split(args, ',').map((x) => tick(x.split('=')[0]!.trim().split(/[\s*&]+/).pop()!)) : [];
  return [`Starts your own set of steps, called ${tick(name)}. They run only when another line says ${tick(`${name}()`)}.`, ...(got.length ? [`${and(got)} ${got.length > 1 ? 'are' : 'is'} given to it each time it runs.`] : []), ...(type === 'void' ? [] : [`It gives back ${BOX[type.replace(/\s+/g, ' ')] ?? `${an(type)}`} when it finishes.`])];
}

/** The line that an end bracket belongs to. */
function opener(a: Around): number | null {
  const text = strip(a.lines.join('\n'), 'cpp').split('\n');
  let deep = 0;
  for (let i = a.at; i >= 0; i--) {
    const l = text[i]!, from = i === a.at ? l.indexOf('}') : l.length - 1;
    for (let k = from; k >= 0; k--) { if (l[k] === '}') deep++; else if (l[k] === '{' && --deep === 0) return i; }
  }
  return null;
}
const short = (l: string) => { const x = l.trim().replace(/\s*\/\/.*$/, '').replace(/\s*\{\s*$/, ''); return x.length > 44 ? `${x.slice(0, 42)}…` : x; };

function loopFor(inside: string, a: Around): string[] {
  const each = /^(?:const\s+)?[\w:]+\s*[&*]?\s*(\w+)\s*:\s*(.+)$/.exec(inside.trim());
  if (each) return [`Goes through ${tick(each[2]!)} one thing at a time. Each time, ${tick(each[1]!)} is the next one.`];
  const [a1 = '', b = '', c = ''] = split(inside, ';').map((x) => x.trim()), start = /^(?:[\w ]+\s)?(\w+)\s*=\s*(.+)$/.exec(a1), q = parse(b);
  if (!start || !q) { a.unsure = true; return ['Repeats the steps between its { and }.']; }
  const name = start[1]!, from = parse(start[2]!), step = new RegExp(`^(?:${name}\\+\\+|\\+\\+${name}|${name}--|--${name}|${name}\\s*([-+*/])=\\s*(.+)|${name}\\s*=\\s*${name}\\s*([-+*/])\\s*(.+))$`).exec(c.replace(/\s*([-+]{2})\s*/, '$1'));
  const op = step?.[1] ?? step?.[3] ?? (/--/.test(c) ? '-' : '+'), by = step?.[2] ?? step?.[4] ?? '1', times = q.t === 'bin' && q.op === '<' && start[2] === '0' && op === '+' && by === '1' && write(q.a) === name;
  return [times ? `Repeats the steps between its { and }, ${say(q.b, a)} times.` : `Repeats the steps between its { and } for as long as ${ask(q, a)}.`,
    times ? `${tick(name)} counts them, starting at 0.` : `${tick(name)} starts at ${from ? say(from, a) : start[2]}, and ${op === '+' ? `goes up by ${by}` : op === '-' ? `goes down by ${by}` : op === '*' ? `is multiplied by ${by}` : `is divided by ${by}`} each time.`,
    ...(from && q.t === 'bin' && write(q.a) === name && never(Number(a.fixed.get(start[2]!) ?? start[2]), q.op, Number(a.fixed.get(write(q.b)) ?? write(q.b))) ? [`That isn't so at the start, so the steps never run.`] : [])];
}
const never = (x: number, op: string, y: number) => Number.isFinite(x) && Number.isFinite(y) && !({ '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y } as Record<string, boolean>)[op] && /^[<>]=?$/.test(op);

const plain = (v: Node | null) => !!v && (['num', 'name', 'dot', 'text'].includes(v.t) || (v.t === 'un' && v.op === '-' && v.a.t === 'num'));
/** One statement, without its semicolon. */
function statement(s: string, a: Around): string[] {
  let m: RegExpExecArray | null;
  const text = s.trim(), py = a.lang === 'python';
  const unknown = () => { a.unsure = true; return [`Voltwren can't read ${tick(short(text))} well enough to explain it.`]; };
  if (/^return\b/.test(text)) { const r = text.slice(6).trim(), v = r && parse(r); return [!r ? 'Stops these steps here and goes back.' : v ? `Stops these steps here, and gives back ${say(v, a)}.` : `Stops these steps here, and gives back ${tick(r)}.`]; }
  if (text === 'break') return ['Jumps out of the loop straight away.'];
  if (text === 'continue') return ['Skips the rest of this turn, and starts the loop\'s next one.'];
  if (text === 'pass') return ['Does nothing. Python needs at least one line here.'];
  if ((m = /^global\s+(.+)$/.exec(text))) return [`Lets these steps change ${and(m[1]!.split(',').map((x) => tick(x.trim())))}, which ${/,/.test(m[1]!) ? 'belong' : 'belongs'} to the whole program.`];
  if ((m = /^(\w+)\s*(\+\+|--)$/.exec(text) ?? /^(?:\+\+|--)(\w+)$/.exec(text))) return [/\+\+/.test(text) ? `Adds 1 to ${tick(m[1]!)}.` : `Takes 1 away from ${tick(m[1]!)}.`];
  // A new box for a value, or a new thing from a library.
  if (!py) {
    if ((m = /^((?:static\s+|volatile\s+|const\s+|constexpr\s+)*)((?:unsigned\s+|signed\s+)?(?:long\s+long|long\s+int|[\w:]+)\s*[*&]?)\s+(\*?\w+)\s*(\[[^\]]*\])?\s*(?:=\s*(.+))?$/.exec(text)) && !/^(?:return|else|delete|new|goto)$/.test(m[2]!.trim())) {
      const fixed = /const/.test(m[1]!), type = m[2]!.replace(/\s+/g, ' ').replace(/ ?\*$/, '*').trim(), name = m[3]!.replace('*', ''), v = m[5] ? parse(m[5]) : null, box = BOX[type];
      const stays = /static/.test(m[1]!) ? ['"static" means it keeps its value the next time these steps run.'] : /volatile/.test(m[1]!) ? ['"volatile" warns that it can change at any moment.'] : [];
      if (m[4]) return [`Makes a list called ${tick(name)}${v ? v.t === 'list' ? `, with ${v.all.length} things in it` : `, holding ${say(v, a)}` : m[4] !== '[]' ? `, with room for ${m[4].slice(1, -1)} things` : ''}. The first one is number 0.`, ...(fixed ? ['"const" means it never changes.'] : []), ...stays];
      if (!box && !v && !m[5]) return [/^[A-Z]/.test(type) || /_t$/.test(type) ? `Makes ${tick(name)}, ${an(type)}. ${a.kinds.get(name) ? 'From now on, that name stands for the real part.' : ''}`.trim() : `Makes ${tick(name)}, ${an(type)}.`];
      if (fixed && v) { const at = isPin(m[5]!.trim()) && a.wiring.parts.find((p) => Object.values(p.pins).includes(/^\d+$/.test(m![5]!) ? pinName(a.board, Number(m![5])) : m![5]!.trim())); return [`Gives ${say(v, a)} the name ${tick(name)}, and it never changes.`, ...(at && /^[A-Z_]+$/.test(name) && !/COUNT|NUM|LIGHTS|SIZE|MAX|MIN/.test(name) ? [`That is the pin where your ${at.name} is.`] : [])]; }
      return [m[5] ? plain(v) ? `Makes a box called ${tick(name)}${box ? ` for ${box}` : ''}, and puts ${say(v!, a)} in it.` : `Makes a box called ${tick(name)}${box ? ` for ${box}` : ''}. In it goes ${v ? say(v, a) : tick(m[5])}.` : `Makes an empty box called ${tick(name)}${box ? ` for ${box}` : ''}.`, ...stays];
    }
    if ((m = /^(?:static\s+)?((?:unsigned\s+)?[a-z]\w*)\s+(\w+(?:\s*=\s*[^,]+)?(?:\s*,\s*\w+(?:\s*=\s*[^,]+)?)+)$/.exec(text)) || (m = /^([a-z]\w*_t)\s+(\w+(?:\s*,\s*\w+)+)$/.exec(text))) { const names = m[2]!.split(',').map((x) => tick(x.split('=')[0]!.trim())); return [`Makes ${names.length} boxes, each for ${BOX[m[1]!] ?? `${an(m[1]!)}`}: ${and(names)}.`]; }
    if ((m = /^(?:static\s+)?([A-Z]\w*)\s+(\w+)\s*\((.*)\)$/.exec(text))) {
      const args = split(m[3]!, ',').map((x) => parse(x.trim())), kind = m[1]!;
      if (/NeoPixel/.test(kind) && args[0] && args[1]) return [`Makes ${tick(m[2]!)}, a colour strip with ${say(args[0], a)} lights on ${pin(args[1], a)}.`];
      if (/SSD1306/.test(kind) && args[0] && args[1]) return [`Makes ${tick(m[2]!)}, a screen ${say(args[0], a)} dots wide and ${say(args[1], a)} dots high.`];
      if (/LiquidCrystal_I2C/.test(kind) && args[2]) return [`Makes ${tick(m[2]!)}, a screen with ${say(args[1]!, a)} letters on each of ${say(args[2], a)} lines. Its address is ${say(args[0]!, a)}.`];
      return [`Makes ${tick(m[2]!)}, ${an(kind)}, set up with ${and(args.map((x, i) => (x ? say(x, a) : tick(split(m![3]!, ',')[i]!.trim()))))}.`];
    }
  }
  // Changing something that is there already.
  const eq = /^(.+?)\s*(\+|-|\*|\/\/|\/|%|\||&|<<|>>)?=(?!=)\s*(.+)$/.exec(text);
  if (eq && !/[=!<>]$/.test(eq[1]!) && !/\(/.test(eq[1]!)) {
    const [, left, op, right] = eq as unknown as [string, string, string | undefined, string], v = parse(right), names = split(left, ',').map((x) => x.trim());
    if (!v) return [`Puts ${tick(right)} in ${tick(left)}.`];
    if (names.length > 1) return [`Takes ${say(v, a)} apart, into ${and(names.map(tick))}.`];
    const to = parse(left), where = to?.t === 'at' ? say(to, a) : tick(left);
    if (op) return [({ '+': `Adds ${say(v, a)} to ${where}.`, '-': `Takes ${say(v, a)} away from ${where}.`, '*': `Multiplies ${where} by ${say(v, a)}.`, '/': `Divides ${where} by ${say(v, a)}.`, '//': `Divides ${where} by ${say(v, a)}, without the part after the point.`, '|': `Adds the bits of ${say(v, a)} to ${where}.` } as Record<string, string>)[op] ?? `Changes ${where}, using ${say(v, a)}.`];
    if (v.t === 'bin' && '+-'.includes(v.op) && write(v.a) === left) return [v.op === '+' ? `Adds ${say(v.b, a)} to ${where}.` : `Takes ${say(v.b, a)} away from ${where}.`];
    if (v.t === 'un' && v.op === '!' && write(v.a) === left) return [`Swaps ${where} over: true becomes false, and false becomes true.`];
    if (v.t === 'un' && v.op === '-' && write(v.a) === left) return [`Swaps ${where} between plus and minus.`];
    if (py && a.kinds.get(left) && v.t === 'call') return [`Makes ${where}: ${say(v, a)}.`];
    if (/NeoPixel/.test(a.kinds.get(to?.t === 'at' ? write(to.of) : '') ?? '') && v.t === 'list' && to?.t === 'at') return [`Gives light number ${say(to.i, a)} on ${say(to.of, a)} a colour: red ${say(v.all[0]!, a)}, green ${say(v.all[1]!, a)} and blue ${say(v.all[2]!, a)}. It shows at the next write().`];
    return [plain(v) ? `Puts ${say(v, a)} in ${where}.` : `Works out ${say(v, a)}. The answer goes in ${where}.`];
  }
  const n = parse(text);
  return n ? act(n, a) : unknown();
}

function cppLine(code: string, a: Around): string[] {
  let m: RegExpExecArray | null;
  if ((m = /^#\s*include\s*([<"])([^>"]+)/.exec(code))) return [m[1] === '"' ? `Brings in ${m[2]}, another file in this project.` : m[2] === 'Arduino.h' ? 'Brings in the ordinary Arduino commands.' : `Brings in the ${m[2]!.replace(/\.h$/, '')} library, so this program can use its commands.`];
  if (/^#\s*pragma\s+once/.test(code)) return ['Makes sure this file is only brought in once, even if two others ask for it.'];
  if ((m = /^#\s*define\s+(\w+)\s*(.*)$/.exec(code))) return [m[2] ? `Wherever this program says ${tick(m[1]!)}, the compiler reads ${tick(m[2])} instead.` : `Switches on the word ${tick(m[1]!)} for the compiler.`];
  if (/^#/.test(code)) return ['A message to the compiler about which lines to use.'];
  if ((m = /^(?:class|struct)\s+(\w+)/.exec(code))) return [`Starts a plan for a new kind of thing, called ${tick(m[1]!)}. The lines inside say what it holds and what it can do.`];
  if (/^(?:public|private|protected)\s*:$/.test(code)) return [/public/.test(code) ? 'The rest of the program can use what comes next.' : 'Only this plan\'s own steps can use what comes next.'];
  if (/^using\b/.test(code)) return ['Lets this plan use the ordinary version of something as well.'];
  const back = code.startsWith('}');
  if (back) {
    const from = opener(a), rest = code.slice(1).trim().replace(/^;$/, ''), ended = from === null ? 'Ends a group of steps.' : `Ends the steps that started on line ${from + 1}: ${tick(short(a.lines[from]!))}.`;
    return rest ? [ended, ...cppLine(rest, a)] : [ended];
  }
  if (code === '{') return ['Starts a group of steps.'];
  if ((m = /^(else\s+)?(if|while|for|switch)\s*\(/.exec(code))) {
    const open = m[0].length - 1;
    let deep = 0, end = -1;
    for (let i = open, q = ''; i < code.length; i++) { const c = code[i]!; if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '(') deep++; else if (c === ')' && !--deep) { end = i; break; } }
    if (end < 0) return ['This line starts a question or a loop, but one of its brackets is missing.'];
    const inside = code.slice(open + 1, end), rest = code.slice(end + 1).trim(), body = rest.replace(/^\{\s*/, '').replace(/\}\s*$/, '').trim(), q = m[2] === 'for' ? null : parse(inside), block = rest.startsWith('{') && !body;
    const set = /^\s*(\w+)\s*=\s*([^=].*)$/.exec(inside);
    let head: string[];
    if (m[2] === 'for') head = loopFor(inside, a);
    else if (set && m[2] !== 'switch') head = [`Careful: one = puts ${tick(set[2]!.trim())} in ${tick(set[1]!)}. It doesn't ask if they are the same.`, 'To ask, use ==.'];
    else if (!q) { a.unsure = true; head = [`Asks a question: ${tick(inside.trim())}.`]; }
    else if (m[2] === 'switch') head = [`Looks at ${say(q, a)}, and jumps to the "case" that matches it.`];
    else if (m[2] === 'while') head = ask(q, a) === 'always' ? ['Repeats the steps between its { and } for ever.'] : rest === ';' ? [`Waits here for as long as ${ask(q, a)}.`] : [`Repeats ${block ? 'the steps between its { and } ' : 'the next step '}for as long as ${ask(q, a)}.`];
    else head = [`${m[1] ? 'If not, asks another question: does' : 'Does'} the ${block ? 'steps between its { and }' : 'next step'} only if ${ask(q, a)}.`.replace('asks another question: does', 'does')];
    return body && body !== ';' ? [...head, ...cppLine(body, a)] : head;
  }
  if ((m = /^else\b\s*\{?\s*(.*?)\}?$/.exec(code))) return [`Otherwise, ${/^else\s*\{?$/.test(code) ? 'does the steps from here to the next }' : 'does this'}.`, ...(m[1] ? cppLine(m[1], a) : [])];
  if (/^do\b/.test(code)) return ['Does the steps between its { and } once, then checks whether to do them again.'];
  if ((m = /^case\s+(.+?):\s*(.*)$/.exec(code))) return [`Starts here when the value is ${tick(m[1]!)}.`, ...(m[2] ? cppLine(m[2], a) : [])];
  if (/^default\s*:/.test(code)) return ['Starts here when no "case" matched.'];
  if ((m = /^(?:explicit\s+)?([A-Z]\w*)\s*\([^)]*\)\s*(?::.*)?\{/.exec(code))) return [`Says what happens when a new ${tick(m[1]!)} is made.`];
  const brace = code.indexOf('{');
  if (brace > 0) {
    const head = code.slice(0, brace).trim().replace(/\)\s*:\s*.+$/, ')'), rest = code.slice(brace + 1).replace(/\}\s*;?\s*$/, '').trim();
    if ((m = FUNCTION.exec(head)) && !/=/.test(head.replace(/\(.*\)/, ''))) return [...header(m[1]!.trim(), m[2]!, m[3]!), ...(rest ? rest.split(';').map((x) => x.trim()).filter(Boolean).flatMap((x) => statement(x, a)) : [])];
  }
  if ((m = FUNCTION.exec(code.replace(/;$/, ''))) && code.endsWith(';') && /^(?:void|int|float|bool|long|String)$/.test(m[1]!) && (!m[3]!.trim() || /^\s*(?:const\s+)?[\w]+[\s*&]+\w+/.test(m[3]!))) return [`Promises that the steps called ${tick(m[2]!)} come later in the program.`];
  const parts = split(code, ';').map((x) => x.trim()).filter(Boolean), out = parts.flatMap((x) => statement(x, a));
  if (!/[;{}:,]$/.test(code) && !a.unsure && parts.length === 1) out.push('It looks as if the ; at the end is missing.');
  return out;
}

function pythonLine(code: string, a: Around): string[] {
  let m: RegExpExecArray | null;
  const colon = (x: string) => (/:$/.test(x) ? [] : ['It looks as if the : at the end is missing.']);
  if ((m = /^from\s+(\S+)\s+import\s+(.+)$/.exec(code))) return [`Brings in ${m[2] === '*' ? 'everything' : and(m[2]!.split(',').map((x) => tick(x.trim())))} from ${tick(m[1]!)}, so this program can use ${/,|\*/.test(m[2]!) ? 'them' : 'it'}.`];
  if ((m = /^import\s+(.+)$/.exec(code))) return [`Brings in ${and(m[1]!.split(',').map((x) => tick(x.trim())))}, so this program can use ${/,/.test(m[1]!) ? 'them' : 'it'}.`];
  if ((m = /^def\s+(\w+)\s*\((.*)\)\s*:?$/.exec(code))) return [...header('void', m[1]!, m[2]!), 'The lines pushed in below it are its steps.', ...colon(code)];
  if ((m = /^class\s+(\w+)/.exec(code))) return [`Starts a plan for a new kind of thing, called ${tick(m[1]!)}.`];
  if ((m = /^(if|elif|while)\s+(.+?)\s*:?$/.exec(code))) {
    const q = parse(m[2]!), set = /^(\w+)\s*=\s*([^=].*)$/.exec(m[2]!);
    if (set) return [`Python won't run this. One = puts something in a name. To ask if they are the same, use ==.`];
    if (!q) { a.unsure = true; return [`Asks a question: ${tick(m[2]!)}.`]; }
    const what = ask(q, a);
    return [m[1] === 'while' ? what === 'always' ? 'Repeats the lines pushed in below it for ever.' : `Repeats the lines pushed in below it for as long as ${what}.` : `${m[1] === 'elif' ? 'If not, does' : 'Does'} the lines pushed in below it only if ${what}.`, ...colon(code)];
  }
  if (/^else\b/.test(code)) return ['Otherwise, does the lines pushed in below it.', ...colon(code)];
  if ((m = /^for\s+(.+?)\s+in\s+(.+?)\s*:?$/.exec(code))) { const q = parse(m[2]!), one = q?.t === 'call' && write(q.f) === 'range' && q.args.length === 1; return [one ? `Repeats the lines pushed in below it, ${say((q as Extract<Node, { t: 'call' }>).args[0]!, a)} times.` : `Repeats the lines pushed in below it, once for each of ${q ? say(q, a) : tick(m[2]!)}.`, one ? `${tick(m[1]!)} counts them, starting at 0.` : `Each time, ${tick(m[1]!)} is the next one.`, ...colon(code)]; }
  if (/^try\b/.test(code)) return ['Tries the lines pushed in below it. If one goes wrong, the program carries on at "except".'];
  if (/^except\b/.test(code)) return ['Does the lines pushed in below it only if something went wrong in "try".'];
  if (/^finally\b/.test(code)) return ['Does the lines pushed in below it at the end, whatever happened.'];
  return split(code, ';').map((x) => x.trim()).filter(Boolean).flatMap((x) => statement(x, a));
}

/** Explains line `line` (counting from 1) of a file. */
export function explainLine(p: Pick<Project, 'files' | 'wiring'> & { meta: { lang: Lang; board: Board } }, file: string, line: number): Explained {
  const lang: Lang = file.endsWith('.py') ? 'python' : 'cpp', text = p.files[file] ?? '', all = text.split('\n'), raw = (all[line - 1] ?? '').trim();
  const done = (lines: string[], note: string | null = null, sure = true) => ({ lines, note, sure });
  if (!raw) return done(['An empty line. It only makes the program easier to read.']);
  if (file.endsWith('.txt')) return done(['Words for people to read. This file isn\'t code.']);
  const bare = strip(text, lang, true).split('\n'), code = (bare[line - 1] ?? '').trim();
  const mark = lang === 'cpp' ? '//' : '#', cut = raw.length > code.length && raw.startsWith(code) ? raw.slice(code.length).trim() : '';
  const note = cut.startsWith(mark) ? cut.replace(/^(?:\/\/|#)+\s*/, '').trim() || null : null;
  if (!code) return done([`A note for people. The board skips everything after ${mark}.`], note);
  const a = lookAround(p.files, file, lang, p.meta.board, p.wiring, line - 1);
  const out = lang === 'cpp' ? cppLine(code, a) : pythonLine(code, a);
  return done(out.map(big).filter((x, i, l) => l.indexOf(x) === i), note, !a.unsure);
}

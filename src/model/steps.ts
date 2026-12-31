// Pause and step: adds a stop before each line of a program, so the simulator can wait there and show the values.
// The person's own files never change. Only the copy that goes to the simulator does.
import { strip } from './code';

/** A value the program can report, and how to read what it sends. */
interface Seen { name: string; send: string }
export interface Stepped {
  files: Record<string, string>;
  /** The names behind the numbers the program sends. */
  names: string[];
  /** The files that have stops in them. */
  order: string[];
}
export interface At { file: string; line: number; values: [string, string][] }

const PER_FILE = 100_000;
export const HELPER = 'voltwren_step.h';
/** Raw text the program sends at each stop: a 1, the place, each value, then a 2. */
const HELPER_TEXT = `// Voltwren adds this for "Step" in the simulator. It never goes on a real board.
#pragma once
#include <Arduino.h>
void _vw_globals();
#ifdef __AVR__
static inline bool _vw_on() { return GPIOR0 & 1; }
static inline void _vw_out(char c) { GPIOR2 = c; }
static inline void _vw_wait() {}
#else
#include "driver/gpio.h"
#include "esp_rom_sys.h"
static inline bool _vw_on() {
  static bool ready = false;
  if (!ready) {
    ready = true;
    gpio_set_direction((gpio_num_t)37, GPIO_MODE_INPUT);
    gpio_set_direction((gpio_num_t)38, GPIO_MODE_INPUT);
  }
  return !gpio_get_level((gpio_num_t)37);
}
static inline void _vw_out(char c) { esp_rom_printf("%c", c); }
static int _vw_was;
static inline void _vw_wait() {
  while (gpio_get_level((gpio_num_t)38) == _vw_was && _vw_on()) vTaskDelay(1);
}
#endif
__attribute__((noinline, unused)) static void _vw_hex(unsigned long v, byte n) {
  while (n--) _vw_out("0123456789abcdef"[(v >> (4 * n)) & 15]);
}
__attribute__((noinline, unused)) static void _vw_num(byte id, char kind, unsigned long v) {
  _vw_out(',');
  _vw_hex(id, 2);
  _vw_out(kind);
  _vw_hex(v, 8);
}
__attribute__((unused)) static void _vw_see(byte id, long v) { _vw_num(id, 'i', (unsigned long)v); }
__attribute__((unused)) static void _vw_see(byte id, unsigned long v) { _vw_num(id, 'u', v); }
__attribute__((unused)) static void _vw_see(byte id, bool v) { _vw_num(id, 'b', v); }
__attribute__((unused)) static void _vw_see(byte id, char v) { _vw_num(id, 'c', (byte)v); }
__attribute__((unused)) static void _vw_see(byte id, float v) {
  uint32_t bits;
  memcpy(&bits, &v, 4);
  _vw_num(id, 'f', bits);
}
__attribute__((noinline, unused)) static void _vw_see(byte id, const char* v) {
  _vw_out(',');
  _vw_hex(id, 2);
  _vw_out('s');
  for (byte i = 0; v && v[i] && i < 40; i++) _vw_hex((byte)v[i], 2);
}
template <class T, unsigned N> static void _vw_list(byte id, const T (&v)[N]) {
  for (byte i = 0; i < N && i < 8; i++) _vw_see(id, (float)v[i]);
}
__attribute__((unused)) static void _vw_at(unsigned long place) {
  _vw_out(1);
  _vw_hex(place, 8);
  _vw_globals();
}
__attribute__((unused)) static void _vw_go() {
#ifndef __AVR__
  _vw_was = gpio_get_level((gpio_num_t)38);
#endif
  _vw_out(2);
  _vw_wait();
}
`;

const TYPE = String.raw`(?:(?:static|const|volatile|register)\s+)*(unsigned\s+(?:long(?:\s+long)?|int|short|char)|unsigned|signed\s+char|long(?:\s+(?:long|int))?|int|short|byte|word|bool|boolean|char|float|double|size_t|u?int(?:8|16|32)_t|String)\b\s*`;
const DECLARES = new RegExp(`^\\s*${TYPE}(?=[\\w*&])`);

/** Splits at commas that aren't inside brackets. */
function split(text: string): string[] {
  const out = [''];
  let depth = 0;
  for (const c of text) {
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    if (c === ',' && !depth) out.push('');
    else out[out.length - 1] += c;
  }
  return out;
}
/** The plain variables in one declaration, such as "int a = 1, b;". */
function declared(statement: string, parameter = false): Seen[] {
  const m = DECLARES.exec(statement);
  if (!m) return [];
  const type = m[1]!.replace(/\s+/g, ' '), volatile = /\bvolatile\b/.test(m[0]);
  const found: Seen[] = [];
  for (const d of split(statement.slice(m[0].length).replace(/;.*$/s, ''))) {
    const [, star, name, list, after] = /^\s*([*&]?)\s*(?:const\s+)?(\w+)\s*((?:\[[^\]]*\]\s*)*)\s*(.?)/s.exec(d) ?? [];
    if (!name || after === '(' || /^(const|volatile)$/.test(name)) continue;
    const text = type === 'char' && (star === '*' || !!list) && !/\]\s*\[/.test(list ?? '') && !(star && list);
    if (text) { if (!volatile) found.push({ name, send: `_vw_see(#,(const char*)${name})` }); continue; }
    if (star === '*') continue;
    if (list) {
      if (!parameter && !volatile && type !== 'String' && !/\]\s*\[/.test(list)) found.push({ name, send: `_vw_list(#,${name})` });
      continue;
    }
    const as = type === 'String' ? `${name}.c_str()` : type === 'bool' || type === 'boolean' ? `(bool)${name}` : type === 'char' ? `(char)${name}` : type === 'float' || type === 'double' ? `(float)${name}`
      : /^(u|byte|word|size_t)/.test(type) ? `(unsigned long)${name}` : `(long)${name}`;
    found.push({ name, send: `_vw_see(#,${as})` });
  }
  return found;
}

/** Text in quotes, comments and # lines blanked out, with everything still in its place. */
function bare(code: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, ' ');
  const raw = code.replace(/\bR"([^\s()\\]{0,16})\([\s\S]*?\)\1"/g, (m) => `"${blank(m).slice(2)}"`);
  return strip(raw, 'cpp').replace(/^[ \t]*#(?:\\\n|[^\n])*/gm, blank);
}

interface Block {
  kind: 'code' | 'round' | 'other' | 'skip'; vars: Seen[];
  /** Names outside can't be seen from in here. */
  wall: boolean; isDo?: boolean; endsDo?: boolean }

/** Puts a stop before each statement. Lines stay where they were. */
function stopsIn(code: string, file: number, id: (s: Seen) => string, skip: Set<string>): { code: string; globals: Seen[] } {
  const text = bare(code), globals: Seen[] = [], stack: Block[] = [];
  const out: string[] = [];
  let copied = 0, line = 1, start = 0, fresh = true;
  const top = () => stack.at(-1);
  const boundary = (at: number) => { start = at; fresh = true; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '\n') line++;
    if (/\s/.test(c)) continue;
    const here = top();
    if (fresh && c !== ';' && c !== '}') {
      fresh = false;
      start = i;
      const word = /^\w+/.exec(text.slice(i, i + 40))?.[0] ?? '';
      if (here?.kind === 'code' && c !== '{' && !['else', 'case', 'default', 'catch'].includes(word) && !(word === 'while' && here.endsDo) && !/^\w+\s*:(?!:)/.test(text.slice(i, i + 60))) {
        const seen: Seen[] = [];
        for (let k = stack.length - 1; k >= 0; k--) {
          for (const v of stack[k]!.vars) if (!seen.some((s) => s.name === v.name)) seen.push(v);
          if (stack[k]!.wall) break;
        }
        out.push(code.slice(copied, i), `if(_vw_on()){_vw_at(${file * PER_FILE + line});${seen.map((s) => s.send.replace('#', id(s)) + ';').join('')}_vw_go();}`);
        copied = i;
      }
      if (here) here.endsDo = false;
    }
    const header = () => text.slice(start, i);
    if (c === '(' || c === '[') stack.push({ kind: here?.kind === 'skip' ? 'skip' : 'round', vars: [], wall: false });
    else if (c === ')' || c === ']') stack.pop();
    else if (c === '{') {
      const h = header(), prev = /(\w+|\S)\s*$/.exec(h)?.[1] ?? '';
      const lambda = /\[[^[\]]*\]\s*(?:\([^()]*\))?\s*(?:mutable)?\s*(?:->[\w\s:&*<>]+)?$/.test(h);
      const isCode = prev === ')' || lambda || ['else', 'do', 'try'].includes(prev) || (['const', 'override', 'noexcept', 'mutable', 'final'].includes(prev) && h.includes(')')) || /\)\s*->\s*[\w\s:&*<>]+$/.test(h) || (here?.kind === 'code' && !h.trim());
      // Stopping inside an interrupt would freeze the board, and "constexpr" code runs while it compiles.
      const never = here?.kind === 'skip' || /\bconstexpr\b|\bISR\s*\(|\bIRAM_ATTR\b|\bICACHE_RAM_ATTR\b/.test(h) || (!here && skip.has(/(\w+)\s*\([^()]*\)\s*$/.exec(h)?.[1] ?? ''));
      const block: Block = { kind: never ? 'skip' : isCode ? 'code' : 'other', vars: [], wall: lambda || here?.kind !== 'code' };
      if (block.kind === 'code') {
        const inside = /\(([^()]*(?:\([^()]*\)[^()]*)*)\)[^()]*$/.exec(h)?.[1] ?? '';
        if (/^\s*for\b/.test(h)) block.vars = declared(inside.split(inside.includes(';') ? ';' : ':')[0]!);
        else if (block.wall) block.vars = split(inside).flatMap((x) => declared(x, true));
      }
      stack.push({ ...block, isDo: prev === 'do' });
      if (block.kind === 'code') boundary(i + 1);
      else if (block.kind === 'other' && !h.includes('=')) boundary(i + 1);
      continue;
    } else if (c === '}') {
      const gone = stack.pop();
      const now = top();
      if (gone && (gone.kind === 'code' || gone.kind === 'skip') && now?.kind !== 'round') {
        if (now) now.endsDo = gone.isDo;
        boundary(i + 1);
      } else if (gone?.kind === 'other' && !now && /^\s*(namespace|extern)\b/.test(text.slice(start, i))) boundary(i + 1);
      continue;
    } else if (c === ';' && here?.kind !== 'round') {
      const s = header();
      if (!here && !/^\s*(const|constexpr|extern|typedef)\b|\bconst\b/.test(s)) globals.push(...declared(s));
      else if (here?.kind === 'code') here.vars = [...here.vars, ...declared(s)];
      if (here) here.endsDo = /^\s*do\b/.test(s);
      boundary(i + 1);
    } else if (c === ':' && here?.kind === 'code' && text[i + 1] !== ':' && text[i - 1] !== ':' && /^\s*(case\b[^?]*|default\s*)$/.test(header())) boundary(i + 1);
  }
  out.push(code.slice(copied));
  return { code: out.join(''), globals };
}

/** The program with a stop before each line, or null if there is nothing to stop at. */
export function withStops(files: Record<string, string>): Stepped | null {
  const order = Object.keys(files).filter((f) => /\.(ino|cpp)$/.test(f)).sort((a, b) => Number(b === 'main.ino') - Number(a === 'main.ino'));
  if (order.length > 20 || files[HELPER] !== undefined) return null;
  const names: string[] = [];
  const id = (s: Seen) => {
    let n = names.indexOf(s.name);
    if (n < 0) n = names.push(s.name) - 1;
    return String(Math.min(n, 255));
  };
  const all = order.map((f) => bare(files[f]!)).join('\n');
  const skip = new Set([...all.matchAll(/\battachInterrupt(?:Arg)?\s*\((?:[^(),]|\([^()]*\))*,\s*(\w+)/g)].map((m) => m[1]!));
  const out: Record<string, string> = { ...files, [HELPER]: HELPER_TEXT };
  order.forEach((f, n) => {
    const made = stopsIn(files[f]!, n, id, skip);
    const tail = f === 'main.ino' ? `\nvoid _vw_globals() {${made.globals.map((s) => s.send.replace('#', id(s)) + ';').join('')}}\n` : '';
    out[f] = `#include "${HELPER}"\n#line 1 "src/${f}"\n${made.code}${tail}`;
  });
  return names.length > 255 ? null : { files: out, names, order };
}

/** Reads what the program sent at one stop. */
export function readStop(raw: string, s: Pick<Stepped, 'names' | 'order'>): At | null {
  const [place, ...values] = raw.split(',');
  if (!/^[0-9a-f]{8}$/.test(place ?? '')) return null;
  const n = parseInt(place!, 16), at: At = { file: s.order[Math.floor(n / PER_FILE)] ?? '', line: n % PER_FILE, values: [] };
  for (const v of values) {
    const m = /^([0-9a-f]{2})([iubcfs])([0-9a-f]*)$/.exec(v), name = m && s.names[parseInt(m[1]!, 16)];
    if (!m || !name) continue;
    const bits = parseInt(m[3] || '0', 16) >>> 0;
    const text = m[2] === 'i' ? String(bits | 0) : m[2] === 'u' ? String(bits) : m[2] === 'b' ? (bits ? 'true' : 'false') : m[2] === 'c' ? (bits > 31 && bits < 127 ? `'${String.fromCharCode(bits)}'` : String((bits << 24) >> 24))
      : m[2] === 'f' ? tidy(new Float32Array(new Uint32Array([bits]).buffer)[0]!) : JSON.stringify(new TextDecoder().decode(new Uint8Array((m[3]!.match(/../g) ?? []).map((x) => parseInt(x, 16)))));
    // A list sends one value at a time, under one name.
    const last = at.values.at(-1);
    if (last?.[0] === name) last[1] += `, ${text}`;
    else at.values.push([name, text]);
  }
  return at;
}
const tidy = (x: number) => (Number.isFinite(x) ? String(Number(x.toPrecision(6))) : 'not a number');

/** Takes the stops out of what the program printed. `rest` is the start of one that hasn't all arrived. */
export function takeStops(text: string): { text: string; stops: string[]; rest: string } {
  const stops: string[] = [];
  const clear = text.replace(/\x01([^\x01\x02]*)\x02/g, (_, s: string) => (stops.push(s), ''));
  const open = clear.indexOf('\x01');
  return open < 0 ? { text: clear, stops, rest: '' } : { text: clear.slice(0, open), stops, rest: clear.slice(open) };
}

// ---- MicroPython

/** The program with `_vw(line, …)` before each statement. `lines` gives the real line for each line of the result. */
export function pythonStops(code: string): { code: string; lines: number[] } {
  const src = code.replace(/\r/g, '').split('\n'), clean = strip(code.replace(/\r/g, ''), 'python').split('\n');
  const depth = (s: string) => [...s].reduce((n, c) => n + ('([{'.includes(c) ? 1 : ')]}'.includes(c) ? -1 : 0), 0);
  // Text in triple quotes can run over several lines. `strip` blanks it, so find it by its quotes.
  const inText = new Set<number>();
  for (const m of code.replace(/\r/g, '').matchAll(/#[^\n]*|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g)) {
    const from = code.replace(/\r/g, '').slice(0, m.index).split('\n').length;
    for (let i = 1; i < m[0].split('\n').length; i++) inText.add(from + i);
  }
  const indent = (s: string) => /^[ \t]*/.exec(s)![0].length;
  interface Def { at: number; names: string[]; kind: 'def' | 'class' }
  const defs: Def[] = [];
  const namesIn = (from: number): string[] => {
    const head = clean.slice(from, from + 10).join(' '), args = /\(([^)]*)\)/.exec(head)?.[1] ?? '';
    const names = new Set(args.split(',').map((a) => /^\s*\**\s*(\w+)/.exec(a)?.[1]).filter((x): x is string => !!x && x !== 'self'));
    const base = indent(src[from]!), shared = new Set<string>();
    for (let i = from + 1; i < src.length; i++) {
      const s = clean[i]!;
      if (!s.trim() || inText.has(i + 1)) continue;
      if (indent(s) <= base) break;
      for (const m of s.matchAll(/^\s*(?:global|nonlocal)\s+([\w, ]+)/g)) m[1]!.split(',').forEach((x) => shared.add(x.trim()));
      const m = /^\s*(\w+(?:\s*,\s*\w+)*)\s*(?:[+\-*/%&|^]|\/\/|<<|>>|\*\*)?=(?!=)/.exec(s) ?? /^\s*for\s+(\w+(?:\s*,\s*\w+)*)\s+in\b/.exec(s) ?? /\bas\s+(\w+)\s*:/.exec(s);
      m?.[1]!.split(',').forEach((x) => names.add(x.trim()));
    }
    return [...names].filter((x) => !shared.has(x)).slice(0, 30);
  };
  const out: string[] = [], lines: number[] = [];
  let open = 0, carry = false, decorated = false;
  src.forEach((s, i) => {
    const c = clean[i]!, body = c.trim(), first = !open && !carry && !inText.has(i + 1);
    if (first && (body || s.trim().startsWith('"') || s.trim().startsWith("'"))) {
      const at = indent(s), word = /^\w+/.exec(body)?.[0] ?? '';
      while (defs.length && defs.at(-1)!.at >= at) defs.pop();
      if (!['else', 'elif', 'except', 'finally'].includes(word) && !body.startsWith('@') && !decorated) {
        const mine = defs.at(-1), names = mine?.kind === 'def' ? mine.names : [];
        out.push(`${s.slice(0, at)}_vw(${i + 1}${names.length ? `, ${names.map((x) => `("${x}", lambda: ${x})`).join(', ')}` : ''})`);
        lines.push(i + 1);
      }
      decorated = body.startsWith('@');
      if (/^(async\s+)?def\b/.test(body)) defs.push({ at, kind: 'def', names: namesIn(i) });
      else if (word === 'class') defs.push({ at, kind: 'class', names: [] });
    }
    out.push(s);
    lines.push(i + 1);
    open = Math.max(0, open + depth(c));
    carry = /\\\s*$/.test(c);
  });
  return { code: out.join('\n'), lines };
}
/** Puts the person's own line numbers back into an error message. */
export const realLines = (error: string, lines: number[]) => error.replace(/(File "<stdin>", line )(\d+)/g, (_, a: string, n: string) => a + (lines[Number(n) - 1] ?? n));

import { BOARDS, pinName } from './boards';
import type { Board, Lang, Project } from './types';

/** Code with comments blanked out, and text in quotes too unless it is kept. Line numbers stay the same. */
export function strip(code: string, lang: Lang, keepText = false): string {
  const re = lang === 'cpp'
    ? /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g
    : /#[^\n]*|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g;
  return code.replace(re, (m) => {
    const text = m[0] === '"' || m[0] === "'";
    if (text && keepText) return m;
    const blank = m.replace(/[^\n]/g, ' ');
    return text && !m.includes('\n') && m.length > 1 ? m[0] + blank.slice(2) + m[0] : blank;
  });
}

export interface PinUse {
  pin: string;
  line: number;
  file: string;
  /** What the code does with it. */
  how: 'out' | 'in' | 'pullup' | 'analog' | 'pwm' | 'use' | 'maybe';
  /** The bare number in the code, on a board whose pins have names. */
  bare?: string;
}

/** Finds the pins a program uses, following names such as `const int LED = 13;` and lists such as `int LEDS[] = {5, 6};`. */
export function findPins(project: Pick<Project, 'files'> & { meta: { lang: Lang; board: Board } }): PinUse[] {
  const { lang, board } = project.meta;
  const all = Object.entries(project.files).filter(([f]) => (lang === 'cpp' ? /\.(ino|cpp|h|c|hpp)$/ : /\.py$/).test(f)).map(([f, t]) => [f, strip(t, lang)] as const);
  const names = new Map<string, string>();
  /** A name that stands for several pins: a list, or the counter of a loop. */
  const lists = new Map<string, string[]>();
  const several = (text: string) => text.split(',').map((x) => x.trim()).filter(Boolean);
  for (const [, t] of all) {
    if (lang === 'cpp') {
      for (const m of t.matchAll(/#define[ \t]+(\w+)[ \t]+(\w+)\b/g)) names.set(m[1]!, m[2]!);
      for (const d of t.matchAll(/\b(?:const|constexpr|static|int|byte|uint8_t|gpio_num_t)\b[^;(){}]*?;/g)) {
        for (const m of d[0].matchAll(/(\w+)\s*=\s*(\w+)\s*(?=[,;])/g)) names.set(m[1]!, m[2]!);
      }
      for (const m of t.matchAll(/\b(\w+)\s*\[[^\]]*\]\s*(?:PROGMEM\s*)?=?\s*\{([^{}]*)\}/g)) lists.set(m[1]!, several(m[2]!));
      for (const m of t.matchAll(/\bfor\s*\(\s*(?:const\s+)?\w+\s*&?\s*(\w+)\s*:\s*(?:(\w+)|\{([^{}]*)\})\s*\)/g)) {
        const l = m[3] !== undefined ? several(m[3]) : lists.get(m[2]!);
        if (l) lists.set(m[1]!, l);
      }
      for (const m of t.matchAll(/\bfor\s*\(\s*\w+\s+(\w+)\s*=\s*(\w+)\s*;\s*\1\s*(<=?)\s*(\w+)\s*;/g)) {
        const from = Number(names.get(m[2]!) ?? m[2]), to = Number(names.get(m[4]!) ?? m[4]) - (m[3] === '<' ? 1 : 0);
        if (!(to >= from && to - from < 50)) continue;
        lists.set(m[1]!, Array.from({ length: to - from + 1 }, (_, i) => String(from + i)));
        names.delete(m[1]!);
      }
    } else {
      for (const m of t.matchAll(/^[ \t]*(\w+)[ \t]*=[ \t]*(\d+)[ \t]*$/gm)) names.set(m[1]!, m[2]!);
      for (const m of t.matchAll(/^[ \t]*(\w+)[ \t]*=[ \t]*[[(]([\w,\s]*)[\])]/gm)) lists.set(m[1]!, several(m[2]!));
      for (const m of t.matchAll(/\bfor\s+(\w+)\s+in\s+(?:(\w+)|[[(]([\w,\s]*)[\])])/g)) {
        const l = m[3] !== undefined ? several(m[3]) : lists.get(m[2]!);
        if (l) lists.set(m[1]!, l);
      }
    }
  }
  /** A name can stand for another name, as in `const int BUTTON = D1;`. */
  const follow = (raw: string): string => {
    let v = raw;
    for (let i = 0; i < 5 && names.has(v); i++) v = names.get(v)!;
    return v;
  };
  const real = (raw: string): string | null => {
    const v = follow(raw);
    if (v === 'LED_BUILTIN') return pinName(board, BOARDS[board].led.n);
    if (/^\d+$/.test(v)) return pinName(board, Number(v));
    const id = BOARDS[board].names[v] ?? v;
    return BOARDS[board].pins.some((p) => p.id === id) ? id : null;
  };
  const found: PinUse[] = [];
  const add = (raw: string | undefined, how: PinUse['how'], text: string, at: number, file: string) => {
    if (!raw) return;
    const [, name = '', which] = /^(\w+)(?:\s*\[\s*(.*?)\s*\])?$/.exec(raw) ?? [];
    const list = lists.get(name);
    const one = list && /^\d+$/.test(which ?? '') ? list[Number(which)] : undefined;
    for (const x of one !== undefined ? [one] : list ?? [name]) {
      const pin = real(x);
      if (!pin) continue;
      const v = follow(x);
      found.push({ pin, how, file, line: text.slice(0, at).split('\n').length, ...(/^\d+$/.test(v) && pin !== v ? { bare: v } : {}) });
    }
  };
  for (const [file, t] of all) {
    if (lang === 'cpp') {
      for (const m of t.matchAll(/\bpinMode\s*\(\s*(\w+(?:\s*\[[^\]]*\])?)\s*,\s*(\w+)/g)) add(m[1], m[2] === 'OUTPUT' ? 'out' : m[2] === 'INPUT_PULLUP' ? 'pullup' : 'in', t, m.index, file);
      for (const m of t.matchAll(/\bdigitalWrite\s*\(\s*(\w+\b(?!\s*\?)(?:\s*\[[^\]]*\])?)/g)) add(m[1], 'out', t, m.index, file);
      // One of two pins, as in "digitalWrite(ok ? GREEN : RED, HIGH)".
      for (const m of t.matchAll(/\bdigitalWrite\s*\([^,;?]*\?\s*(\w+)\s*:\s*(\w+)\s*,/g)) for (const x of [m[1], m[2]]) add(x, 'out', t, m.index, file);
      for (const m of t.matchAll(/\bdigitalRead\s*\(\s*(\w+(?:\s*\[[^\]]*\])?)/g)) add(m[1], 'in', t, m.index, file);
      for (const m of t.matchAll(/(?<!randomSeed\s*\(\s*)\banalogRead(?:MilliVolts)?\s*\(\s*(\w+(?:\s*\[[^\]]*\])?)/g)) {
        const raw = follow(m[1]!);
        add(BOARDS[board].family === 'uno' && /^[0-5]$/.test(raw) ? `A${raw}` : m[1], 'analog', t, m.index, file);
      }
      for (const m of t.matchAll(/\b(?:analogWrite|ledcAttach\w*)\s*\(\s*(\w+(?:\s*\[[^\]]*\])?)/g)) add(m[1], 'pwm', t, m.index, file);
      for (const m of t.matchAll(/\b(?:tone|\w+(?:\[[^\]]*\])?\.attach)\s*\(\s*(\w+(?:\s*\[[^\]]*\])?)/g)) add(m[1], 'out', t, m.index, file);
      for (const m of t.matchAll(/\bpulseIn\s*\(\s*(\w+(?:\s*\[[^\]]*\])?)/g)) add(m[1], 'in', t, m.index, file);
      // A pin handed to a library, as in "Adafruit_NeoPixel strip(8, 6, NEO_GRB)". Any number there may be the pin.
      for (const m of t.matchAll(/\b[A-Z]\w*(?:<[^>]*>)?\s+\w+\s*=?\s*[({]([^(){};]+)[)}]\s*[;,]|(?<=\)\s*,\s*)\w+\s*\(([^(){};]+)\)\s*[;,]|\b(?:new\s+)?[A-Z]\w+\s*\(([^(){};]+)\)|\baddLeds\s*<([^>]*)>/g)) {
        for (const x of several((m[1] ?? m[2] ?? m[3] ?? m[4])!)) if (/^\w+$/.test(x)) add(x, 'maybe', t, m.index, file);
      }
    } else {
      for (const m of t.matchAll(/(\w+\s*\(\s*)?(?:machine\.)?\bPin\s*\(\s*(\w+(?:\s*\[[^\]]*\])?)\s*(?:,\s*(?:machine\.)?Pin\.(\w+))?([^)\n]*)/g)) {
        const outer = m[1]?.replace(/\W/g, '');
        const how = outer === 'ADC' ? 'analog' : outer === 'PWM' ? 'pwm' : m[3] === 'OUT' ? 'out' : m[3] === 'IN' ? (/PULL_UP/.test(m[4] ?? '') ? 'pullup' : 'in') : 'use';
        add(m[2], how, t, m.index, file);
      }
    }
  }
  return found;
}

/** The speed the program opens its line to the computer at, or 115200 if it doesn't say. */
export function serialSpeed(project: Pick<Project, 'files'> & { meta: { lang: Lang } }): number {
  if (project.meta.lang === 'python') return 115200;
  const code = Object.entries(project.files).sort(([a], [b]) => Number(b === 'main.ino') - Number(a === 'main.ino')).map(([, t]) => strip(t, 'cpp')).join('\n');
  const raw = /\bSerial\s*\.\s*begin\s*\(\s*(\w+)/.exec(code)?.[1];
  if (!raw) return 115200;
  const named = new RegExp(`\\b${raw}\\s*=?\\s*(\\d+)`).exec(code)?.[1];
  const n = Number.parseInt(/^\d/.test(raw) ? raw : named ?? '', 10);
  return SPEEDS.includes(n) ? n : 115200;
}
export const SPEEDS = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400];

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
  how: 'out' | 'in' | 'pullup' | 'analog' | 'pwm' | 'use';
}

/** Finds the pins a program uses, following simple names such as `const int LED = 13;`. */
export function findPins(project: Pick<Project, 'files'> & { meta: { lang: Lang; board: Board } }): PinUse[] {
  const { lang, board } = project.meta;
  const all = Object.entries(project.files).filter(([f]) => (lang === 'cpp' ? /\.(ino|cpp|h|c|hpp)$/ : /\.py$/).test(f)).map(([f, t]) => [f, strip(t, lang)] as const);
  const names = new Map<string, string>();
  for (const [, t] of all) {
    if (lang === 'cpp') {
      for (const m of t.matchAll(/#define[ \t]+(\w+)[ \t]+(A?\d+)\b/g)) names.set(m[1]!, m[2]!);
      for (const d of t.matchAll(/\b(?:const|constexpr|static|int|byte|uint8_t|gpio_num_t)\b[^;(){}]*?;/g)) {
        for (const m of d[0].matchAll(/(\w+)\s*=\s*(A?\d+)\s*(?=[,;])/g)) names.set(m[1]!, m[2]!);
      }
    } else {
      for (const m of t.matchAll(/^[ \t]*(\w+)[ \t]*=[ \t]*(\d+)[ \t]*$/gm)) names.set(m[1]!, m[2]!);
    }
  }
  const real = (raw: string): string | null => {
    const v = names.get(raw) ?? raw;
    if (v === 'LED_BUILTIN') return board === 'uno' ? '13' : '2';
    if (/^\d+$/.test(v)) return pinName(board, Number(v));
    return BOARDS[board].pins.some((p) => p.id === v) ? v : null;
  };
  const found: PinUse[] = [];
  const add = (raw: string | undefined, how: PinUse['how'], text: string, at: number, file: string) => {
    const pin = raw && real(raw);
    if (pin) found.push({ pin, how, file, line: text.slice(0, at).split('\n').length });
  };
  for (const [file, t] of all) {
    if (lang === 'cpp') {
      for (const m of t.matchAll(/\bpinMode\s*\(\s*(\w+)\s*,\s*(\w+)/g)) add(m[1], m[2] === 'OUTPUT' ? 'out' : m[2] === 'INPUT_PULLUP' ? 'pullup' : 'in', t, m.index, file);
      for (const m of t.matchAll(/\bdigitalWrite\s*\(\s*(\w+)/g)) add(m[1], 'out', t, m.index, file);
      for (const m of t.matchAll(/\bdigitalRead\s*\(\s*(\w+)/g)) add(m[1], 'in', t, m.index, file);
      for (const m of t.matchAll(/(?<!randomSeed\s*\(\s*)\banalogRead\s*\(\s*(\w+)/g)) {
        const raw = names.get(m[1]!) ?? m[1]!;
        add(board === 'uno' && /^[0-5]$/.test(raw) ? `A${raw}` : m[1], 'analog', t, m.index, file);
      }
      for (const m of t.matchAll(/\b(?:analogWrite|ledcAttach\w*)\s*\(\s*(\w+)/g)) add(m[1], 'pwm', t, m.index, file);
      for (const m of t.matchAll(/\b(?:tone|\w+\.attach)\s*\(\s*(\w+)/g)) add(m[1], 'out', t, m.index, file);
      for (const m of t.matchAll(/\bpulseIn\s*\(\s*(\w+)/g)) add(m[1], 'in', t, m.index, file);
    } else {
      for (const m of t.matchAll(/(\w+\s*\(\s*)?(?:machine\.)?\bPin\s*\(\s*(\w+)\s*(?:,\s*(?:machine\.)?Pin\.(\w+))?([^)\n]*)/g)) {
        const outer = m[1]?.replace(/\W/g, '');
        const how = outer === 'ADC' ? 'analog' : outer === 'PWM' ? 'pwm' : m[3] === 'OUT' ? 'out' : m[3] === 'IN' ? (/PULL_UP/.test(m[4] ?? '') ? 'pullup' : 'in') : 'use';
        add(m[2], how, t, m.index, file);
      }
    }
  }
  return found;
}

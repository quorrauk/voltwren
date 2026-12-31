import { strip } from '../model/code';

export interface Calls { header: string; text: string; /** Goes first in setup(). */ setup: string; /** Goes first in loop(). */ loop: string; /** A name that shows the lines are there already. */ sign: string }
/** Adds a header file and a line at the start of setup() and loop(). Gives null if there is no plain setup() and loop(). */
export function addCalls(files: Record<string, string>, c: Calls): Record<string, string> | null {
  let code = files['main.ino'] ?? '';
  if (new RegExp(`\\b${c.sign}\\s*\\(`).test(strip(code, 'cpp'))) return { ...files, [c.header]: c.text };
  for (const [part, line] of [['loop', c.loop], ['setup', c.setup]] as const) {
    const m = new RegExp(`\\bvoid\\s+${part}\\s*\\(\\s*(?:void)?\\s*\\)\\s*\\{`).exec(strip(code, 'cpp'));
    if (!m) return null;
    const at = m.index + m[0].length;
    // Anything else on that line moves to the next one.
    const rest = code.slice(at);
    code = `${code.slice(0, at)}\n  ${line}${/^[ \t]*(\n|$)/.test(rest) ? '' : '\n  '}${rest.replace(/^[ \t]+(?=\S)/, '')}`;
  }
  return { ...files, 'main.ino': `#include "${c.header}"\n${code}`, [c.header]: c.text };
}

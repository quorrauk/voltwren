import type { Lang } from './types';
import { strip } from './code';

export interface Problem {
  file: string;
  line: number;
  /** In plain English. */
  say: string;
  /** What the tool really said. */
  raw: string;
}

/** The last line with code on it, at or before `line`. The compiler often blames the line after the mistake. */
function codeBefore(source: string, line: number, lang: Lang): number {
  const lines = strip(source, lang, true).split('\n');
  for (let i = Math.min(line, lines.length); i > 0; i--) if (lines[i - 1]!.trim()) return i;
  return line;
}

type Rule = [RegExp, (m: RegExpExecArray, line: number, before: number) => string | [string, number]];
const CPP: Rule[] = [
  [/expected ['‘"],['’"] or ['‘"];['’"] before|expected ['‘"];['’"] before/, (_m, line, before) => [`You're missing a semicolon ( ; ) at the end of line ${before}.`, before ?? line]],
  [/expected ['‘"];['’"] at end of input/, (_m, _l, b) => [`You're missing a semicolon ( ; ) at the end of line ${b}.`, b]],
  [/expected ['‘"]}['’"] at end of input/, () => 'A curly bracket was opened with { and never closed. Count them: every { needs its own }.'],
  [/expected ['‘"]\)['’"] before/, () => 'A round bracket is missing. Every ( needs its own ).'],
  [/expected declaration before ['‘"]}['’"]/, () => 'There is one closing curly bracket } too many, or a { is missing higher up.'],
  [/expected unqualified-id before/, () => 'This line is outside setup() and loop(), or there is a stray symbol just above it. Check the brackets above.'],
  [/['‘"](\w+)['’"] was not declared in this scope(?:.*did you mean ['‘"](\w+)['’"])?/, (m) => `Voltwren doesn't know the name "${m[1]}". Check the spelling, including capital letters${m[2] ? `. Did you mean "${m[2]}"?` : ', and check you made it before this line.'}`],
  [/redefinition of ['‘"](?:\w+ )*(\w+)/, (m) => `"${m[1]}" is made twice. Remove or rename one of them.`],
  [/too few arguments to function ['‘"](?:\w+ )*(\w+)/, (m) => `${m[1]}() needs more values between its brackets.`],
  [/too many arguments to function ['‘"](?:\w+ )*(\w+)/, (m) => `${m[1]}() was given too many values between its brackets.`],
  [/no matching function for call to ['‘"](?:\w+::)?(\w+)/, (m) => `${m[1]}() can't take the values you gave it. Check how many there are and what kind they are.`],
  [/(\S+?\.h): No such file or directory/, (m) => `The library file ${m[1]} isn't here. Add its library in the Libraries tab.`],
  [/missing terminating ["'\\]+ character/, () => 'A piece of text was opened with a quote mark and never closed. Add the matching quote mark.'],
  [/invalid conversion from ['‘"](.+?)['’"].* to ['‘"](.+?)['’"]/, (m) => `This line mixes two kinds of value: it has ${kind(m[1]!)} where it needs ${kind(m[2]!)}.`],
  [/undefined reference to [`'‘](\w+)/, (m) => (m[1] === 'setup' || m[1] === 'loop' ? `Every sketch needs a ${m[1]}() function, even an empty one.` : `${m[1]}() is used, but it was never written.`)],
  [/lvalue required as left operand of assignment/, () => 'The left side of = must be a name you can store something in. To compare two things, use ==.'],
  [/expected primary-expression before ['‘"](.+?)['’"]/, (m) => `Something is missing just before "${m[1]}".`],
  [/assignment of read-only variable ['‘"](\w+)/, (m) => `"${m[1]}" was made with const, so it can't change. Remove const if you need to change it.`],
  [/return-statement with a value, in function returning ['‘"]void/, () => 'This function starts with "void", which means it gives nothing back, but it has a return with a value.'],
];
const kind = (t: string) => (/char ?\*|String/.test(t) ? 'text' : /float|double/.test(t) ? 'a decimal number' : /int|long|byte|uint/.test(t) ? 'a whole number' : `"${t}"`);

export function cppProblems(output: string, files: Record<string, string>): Problem[] {
  const found: Problem[] = [];
  for (const raw of output.split('\n')) {
    const m = /(?:^|[\\/])(?:src[\\/])?([\w-]+\.(?:ino|cpp|h|c|hpp))(?:\.cpp)?:(\d+)(?::\d+)?:\s*(?:fatal )?error:\s*(.+)$/.exec(raw);
    const link = /undefined reference to/.test(raw);
    if (!m && !link) continue;
    const file = m && files[m[1]!] !== undefined ? m[1]! : 'main.ino';
    const message = m?.[3] ?? raw;
    let line = m && files[m[1]!] !== undefined ? Number(m[2]) : 1;
    let say = message;
    for (const [re, f] of CPP) {
      const hit = re.exec(message);
      if (!hit) continue;
      const r = f(hit, line, codeBefore(files[file] ?? '', line - 1 || 1, 'cpp'));
      if (typeof r === 'string') say = r;
      else [say, line] = r;
      break;
    }
    if (m && files[m[1]!] === undefined) say = `A library has a problem of its own (${m[1]}). Try another version of it. ${say}`;
    if (!found.some((p) => p.say === say && p.line === line)) found.push({ file, line, say, raw: raw.trim() });
  }
  return found.slice(0, 20);
}

const PY: Rule[] = [
  [/IndentationError|unexpected indent|unindent/, () => 'The spaces at the start of this line don\'t match the lines around it. Python uses them to know what belongs together.'],
  [/SyntaxError/, (_m, line) => `Python can't read line ${line}. Look for a missing colon ( : ), bracket or quote mark, here or on the line above.`],
  [/NameError: name '(\w+)' isn't defined/, (m) => `Python doesn't know the name "${m[1]}". Check the spelling, including capital letters, and check you made it before this line.`],
  [/ImportError: no module named '(.+?)'/, (m) => `There is no module called "${m[1]}". Check the spelling. The simulator only has the common ones.`],
  [/AttributeError: .*?no attribute '(\w+)'/, (m) => `The thing before the dot has no "${m[1]}". Check the spelling.`],
  [/TypeError: unsupported types for (\S+): '(\w+)', '(\w+)'/, (m) => `Python can't combine ${pyKind(m[2]!)} with ${pyKind(m[3]!)} here. Use str(...) to turn a number into text, or int(...) to turn text into a number.`],
  [/TypeError: can't convert '(\w+)' object to (\w+)/, (m) => `This line needs ${pyKind(m[2]!)} but got ${pyKind(m[1]!)}. Use str(...) or int(...) to change it.`],
  [/TypeError: function takes (\d+) positional arguments but (\d+) were given/, (m) => `This function needs ${m[1]} values between its brackets, but got ${m[2]}.`],
  [/ZeroDivisionError/, () => 'This line divides by zero, which has no answer. Check the number first.'],
  [/IndexError/, () => 'This line asks for an item past the end of the list. The first item is number 0.'],
  [/OSError: (?:\[Errno 19\]|.*ENODEV)/, () => 'Nothing answered on the I2C wires. Check the SDA and SCL wires, the power, and the address.'],
  [/ValueError: (.+)/, (m) => `A value isn't allowed here: ${m[1]}.`],
  [/MemoryError/, () => 'The program ran out of memory. Look for a list or text that keeps growing.'],
];
const pyKind = (t: string) => ({ str: 'text', int: 'a whole number', float: 'a decimal number', NoneType: 'nothing (None)', list: 'a list', bool: 'True or False' })[t] ?? `"${t}"`;

export function pythonProblem(message: string): Problem | null {
  const last = message.trim().split('\n').at(-1) ?? '';
  if (!/Error|Exception|Interrupt/.test(last)) return null;
  const spots = [...message.matchAll(/File "(.+?)", line (\d+)/g)];
  const spot = spots.at(-1);
  const file = spot && spot[1] !== '<stdin>' && spot[1] !== '<string>' ? spot[1]!.replace(/^\/+/, '') : 'main.py';
  const line = Number(spot?.[2] ?? 1);
  const all = message.trim();
  for (const [re, f] of PY) {
    const m = re.exec(all);
    if (m) return { file, line, say: f(m, line, line) as string, raw: last };
  }
  return { file, line, say: last, raw: last };
}

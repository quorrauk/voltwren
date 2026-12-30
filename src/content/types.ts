import type { Board, Lang, Part } from '../model/types';
import type { Run } from '../sim/types';

export interface Goal {
  say: string;
  test: (r: Run) => boolean;
}
/** At `ms`, set these parts on the bench. */
export interface Act {
  ms: number;
  set: Record<string, number>;
}
export interface Lesson {
  id: string;
  set: 'learn' | 'sample' | 'bug';
  title: string;
  board: Board;
  lang: Lang;
  libs?: string[];
  /** One or two sentences: what you make and why it is good. */
  intro: string;
  parts: Part[];
  /** One line of code each, then " ~ " and what the line does. */
  code: string;
  helper?: 'display';
  /** The test: what to do to the parts, for how long, and what must happen. */
  acts: Act[];
  ms: number;
  goals: Goal[];
  tryThis?: string[];
  /** For Fix the Bug: swaps the right code for the wrong code. */
  bug?: { right: string; wrong: string; symptom: string; hints: string[]; answer: string };
}

export interface Line { code: string; why: string }
export const readLines = (code: string): Line[] =>
  code.replace(/^\n/, '').replace(/\n$/, '').split('\n').map((l) => {
    const [c, why = ''] = l.split(' ~ ');
    return { code: c!.trimEnd(), why: why.trim() };
  });
export const plainCode = (code: string) => readLines(code).map((l) => l.code).join('\n') + '\n';
/** The code a lesson starts with. For Fix the Bug, that is the broken code. */
export function startCode(l: Lesson): string {
  const right = plainCode(l.code);
  if (!l.bug) return right;
  if (right.split(l.bug.right).length !== 2) throw new Error(`${l.id}: the bug must fit in exactly one place`);
  return right.replace(l.bug.right, () => l.bug!.wrong);
}

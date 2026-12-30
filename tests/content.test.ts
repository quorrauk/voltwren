import { describe, expect, it } from 'vitest';
import { LESSONS, lessonFiles } from '../src/content';
import { plainCode, readLines } from '../src/content/types';
import { check } from '../src/model/checks';

describe('lesson text', () => {
  it('has one id each and safe wiring', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS) {
      const files = lessonFiles(l, plainCode(l.code));
      const w = check({ meta: { name: 'x', board: l.board, lang: l.lang, libs: [], maybePatent: false, lesson: null }, wiring: { parts: l.parts }, files });
      expect(w.filter((x) => x.level !== 'care'), l.id).toEqual([]);
    }
  });
  it('explains every line of a tutorial the first time it matters', () => {
    for (const l of LESSONS.filter((x) => x.set === 'learn')) {
      const lines = readLines(l.code).filter((x) => /\w/.test(x.code));
      const told = lines.filter((x) => x.why).length;
      expect(told / lines.length, l.id).toBeGreaterThanOrEqual(0.7);
    }
  });
});

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LESSONS, lessonFiles, lessonSteps, mark } from '../src/content';
import { plainCode, startCode, type Lesson } from '../src/content/types';
import { cppProblems, pythonProblem } from '../src/model/errors';
import { testPython, type Loader } from '../src/sim/python';
import type { Run } from '../src/sim/types';
import { testUno } from '../src/sim/uno';
import { compile } from './avr';

const boardPy = readFileSync('src/sim/board.py', 'utf8');
const mjs = resolve('node_modules/@micropython/micropython-webassembly-pyscript/micropython.mjs');

async function run(l: Lesson, code: string, name: string): Promise<{ run?: Run; errors?: string }> {
  const files = lessonFiles(l, code);
  const steps = lessonSteps(l, { parts: l.parts });
  if (l.lang === 'python') {
    const { loadMicroPython } = (await import(mjs)) as { loadMicroPython: Loader };
    return { run: await testPython({ load: loadMicroPython, boardPy, files }, steps, l.ms) };
  }
  const built = await compile(name, files);
  if ('errors' in built) return { errors: built.errors };
  // The screen tests replay these programs, as they have no compiler.
  mkdirSync('/tmp/voltwren-hex', { recursive: true });
  writeFileSync(`/tmp/voltwren-hex/${name}.hex`, built.hex);
  return { run: testUno(built.hex, steps, l.ms) };
}

/** Compiles and runs each lesson, and checks that every bug is really a bug. */
export const testLessons = (which: (l: Lesson) => boolean) => describe.concurrent('every lesson', { timeout: 60_000 }, () => {
  for (const l of LESSONS.filter(which)) {
    it(`${l.id} works`, async () => {
      const r = await run(l, plainCode(l.code), l.id);
      expect(r.errors).toBeUndefined();
      expect(r.run!.error).toBeNull();
      expect(mark(l, r.run!).filter((g) => !g.ok), r.run!.serial.slice(0, 600)).toEqual([]);
    });
    if (l.bug) {
      it(`${l.id} is broken until it is fixed`, async () => {
        const code = startCode(l);
        const r = await run(l, code, l.id + '-broken');
        if (r.errors) {
          const p = cppProblems(r.errors, lessonFiles(l, code));
          expect(p.length, r.errors).toBeGreaterThan(0);
          expect(p[0]!.say).not.toMatch(/expected|scope|error/);
        } else {
          if (r.run!.error) expect(pythonProblem(r.run!.error)!.say).not.toMatch(/Traceback|Error:/);
          expect(mark(l, r.run!).some((g) => !g.ok)).toBe(true);
        }
      });
    }
  }
});


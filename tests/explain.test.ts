import { describe, expect, it } from 'vitest';
import { LESSONS, lessonProject } from '../src/content';
import { COURSE, textAt, typedBy } from '../src/content/course';
import { READY, readyProject } from '../src/content/ready';
import { explainLine } from '../src/content/explain';
import { STARTERS, starterProject } from '../src/content/starters';
import type { Board, Lang, Part } from '../src/model/types';

const parts: Part[] = [{ id: 'a', kind: 'led', name: 'Porch light', pins: { signal: '9' } }, { id: 'b', kind: 'button', name: 'Doorbell', pins: { signal: '2' } }];
const say = (code: string, line = 1, board: Board = 'uno', lang: Lang = 'cpp') => explainLine({ files: { [lang === 'cpp' ? 'main.ino' : 'main.py']: code }, wiring: { parts }, meta: { lang, board } }, lang === 'cpp' ? 'main.ino' : 'main.py', line);
const words = (code: string, line = 1) => say(code, line).lines.join(' ');
const py = (code: string, line = 1) => say(code, line, 'esp32', 'python').lines.join(' ');

describe('explain this line', () => {
  it('uses the names of your parts', () => {
    const top = 'const int LIGHT = 9;\nconst int BELL = 2;\npinMode(BELL, INPUT_PULLUP);\n';
    expect(words(top)).toBe('Gives 9 the name `LIGHT`, and it never changes. That is the pin where your Porch light is.');
    expect(words(top + 'digitalWrite(LIGHT, HIGH);', 4)).toBe('Turns on pin 9 (your Porch light).');
    expect(words(top + 'if (digitalRead(BELL) == LOW) {', 4)).toBe('Does the steps between its { and } only if pin 2 (your Doorbell) reads LOW, which means it is pressed.');
    expect(words('if (digitalRead(2) == LOW) {')).not.toContain('pressed');
  });
  it('says sums in the order they are worked out', () => {
    expect(words('x = (a + b) * 2;')).toBe('Works out `a` plus `b`, then times 2. The answer goes in `x`.');
    expect(words('x = a + b * 2;')).toBe('Works out `a` plus (`b` times 2). The answer goes in `x`.');
    expect(words('count = count + 1;')).toBe('Adds 1 to `count`.');
    expect(words('count++;')).toBe('Adds 1 to `count`.');
    expect(words('bool on = a > 5 && !b;')).toContain('true if `a` is more than 5, and `b` is not true, and false if not');
  });
  it('explains loops, and finds where they end', () => {
    expect(words('for (int i = 0; i < 8; i++) {')).toBe('Repeats the steps between its { and }, 8 times. `i` counts them, starting at 0.');
    expect(words('for (int i = 0; i >= 255; i += 5) {')).toContain('never run');
    expect(words('for (int i = 255; i >= 0; i -= 5) {')).not.toContain('never run');
    expect(words('void loop() {\n  if (a) { // {\n    x = "}";\n  }\n}', 4)).toBe('Ends the steps that started on line 2: `if (a)`.');
    expect(words('if (a) {\n  b = 1;\n} else {', 3)).toContain('Otherwise');
    expect(words('if (millis() - last > 1000) {')).toBe('Does the steps between its { and } only if 1 second or more has passed since `last`.');
  });
  it('spots slips', () => {
    expect(words('if (a = 1) {')).toContain('one = puts `1` in `a`');
    expect(words('delay(500)')).toContain('the ; at the end is missing');
    expect(py('while True')).toContain('the : at the end is missing');
    const odd = say('digitalwrite(9, HIGH);'); expect(odd.sure).toBe(false); expect(odd.lines.join(' ')).toContain('Check the spelling');
  });
  it('keeps notes apart from code', () => {
    const e = say('delay(500);  // half a second'); expect(e.note).toBe('half a second'); expect(e.lines).toEqual(['Waits for half a second. Nothing else happens while it waits.']);
    expect(say('// hello').note).toBe('hello'); expect(say('Serial.print("// not a note");').note).toBeNull(); expect(say('').lines[0]).toContain('empty line');
  });
  it('reads MicroPython', () => {
    expect(py('from machine import Pin, PWM')).toBe('Brings in `Pin` and `PWM` from `machine`, so this program can use them.');
    expect(py('b = Pin(4, Pin.IN, Pin.PULL_UP)\nif b.value() == 0:', 2)).toBe('Does the lines pushed in below it only if `b` reads LOW, which means it is pressed.');
    expect(py('for n in range(3):')).toBe('Repeats the lines pushed in below it, 3 times. `n` counts them, starting at 0.');
  });
  it('never falls over, whatever is typed', () => {
    for (const bad of ['(((', '}}}', '"', 'if (', 'for (;;) {', 'int', '= = =', 'x[', 'a ? b', '#', 'else else', 'case', 'délai();', 'int x = ;', '\\', 'f(,)', '@#$%', 'return;;', '{{}', 'std::vector<int> v;', 'auto f = [](int x) { return x; };']) for (const lang of ['cpp', 'python'] as const) {
      const e = say(bad, 1, 'esp32', lang); expect(e.lines.length, bad).toBeGreaterThan(0); expect(e.lines.join(' '), bad).not.toMatch(/undefined|NaN|\[object/);
    }
  });
  it('knows every line in every lesson, sample, ready-made project and starter', () => {
    const lost: string[] = [];
    let n = 0;
    const go = (p: Parameters<typeof explainLine>[0]) => { for (const [f, t] of Object.entries(p.files)) t.split('\n').forEach((l, i) => { const e = explainLine(p, f, i + 1); n++; if (!e.sure) lost.push(l.trim()); expect(e.lines.join(' ').replace(/`[^`]*`/g, ''), l).not.toMatch(/undefined|NaN|…|\[object/); }); };
    for (const l of LESSONS) go(lessonProject(l));
    for (const s of STARTERS) for (const b of ['uno', 'esp32'] as const) { const p = starterProject(s, b); if (p) go({ ...p, meta: p.meta }); }
    for (const r of READY) for (const b of ['uno', 'esp32'] as const) go(readyProject(r, b));
    for (const t of COURSE) for (const b of ['uno', 'esp32'] as const) { const m = t.make(b), last = typedBy(m.steps, m.steps.length); go({ files: { 'main.ino': textAt(m.code, last) }, wiring: { parts: m.parts ?? [] }, meta: { lang: 'cpp', board: b } }); }
    expect(n).toBeGreaterThan(1000);
    // This one is a bug to find: a capital is missing.
    expect([...new Set(lost)]).toEqual(['digitalwrite(LIGHT, HIGH);']);
  });
});

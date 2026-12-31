import type { Board, Lang, Meta, Project, Wiring } from '../model/types';
import { mainFile } from '../model/types';
import { startValue, toInputs } from '../sim/world';
import type { Run, Step } from '../sim/types';
import { BUGS } from './bugs';
import { DISPLAY_H, DISPLAY_PY } from './helpers';
import { LEARN } from './learn';
import { SAMPLES } from './samples';
import { startCode, type Lesson } from './types';

export const LESSONS: Lesson[] = [...LEARN, ...SAMPLES, ...BUGS];
export const lessonById = (id: string | null | undefined) => LESSONS.find((l) => l.id === id);

export function lessonFiles(l: Lesson, code = startCode(l)): Record<string, string> {
  const files = { [mainFile(l.lang)]: code };
  if (l.helper) files[l.lang === 'cpp' ? 'TextDisplay.h' : 'textdisplay.py'] = l.lang === 'cpp' ? DISPLAY_H : DISPLAY_PY;
  return files;
}
export function lessonProject(l: Lesson): Omit<Project, 'slug'> {
  const meta: Meta = { name: l.title.replace(/^(Python )?\d+\. /, ''), board: l.board, lang: l.lang, libs: l.libs ?? [], maybePatent: false, lesson: l.id };
  return { meta, wiring: { parts: structuredClone(l.parts) }, files: lessonFiles(l) };
}

/** The test script for a lesson, using the pins the person has wired. */
export function lessonSteps(l: Lesson, wiring: Wiring): Step[] {
  const bench: Record<string, number> = Object.fromEntries(wiring.parts.map((p) => [p.id, startValue(p)]));
  const steps: Step[] = [{ ms: 0, inputs: toInputs(wiring.parts, bench, l.board) }];
  for (const a of l.acts) {
    Object.assign(bench, a.set);
    steps.push({ ms: a.ms, inputs: toInputs(wiring.parts, bench, l.board) });
  }
  return steps;
}
export interface Marked { say: string; ok: boolean }
export const mark = (l: Lesson, r: Run): Marked[] => l.goals.map((g) => ({ say: g.say, ok: !r.error && g.test(r) }));

const blink = (setUp: string, light: string, on = 'HIGH', off = 'LOW') =>
  `${setUp}void setup() {\n  Serial.begin(115200);\n  pinMode(${light}, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(${light}, ${on});\n  delay(500);\n  digitalWrite(${light}, ${off});\n  delay(500);\n}\n`;
const BLANK: Record<Board, string> = {
  uno: blink('', 'LED_BUILTIN'),
  unor4: blink('', 'LED_BUILTIN'),
  esp32: blink('const int LIGHT = 2;  // the blue light on most ESP32 boards\n\n', 'LIGHT'),
  xiao: blink('// The XIAO\'s own light works backwards: LOW turns it on.\n\n', 'LED_BUILTIN', 'LOW', 'HIGH'),
  c3: blink('// This board\'s own light works backwards: LOW turns it on.\n\n', 'LED_BUILTIN', 'LOW', 'HIGH'),
};
const BLANK_PYTHON = 'from machine import Pin\nfrom time import sleep\n\nlight = Pin(2, Pin.OUT)  # the blue light on most ESP32 boards\n\nwhile True:\n    light.on()\n    sleep(0.5)\n    light.off()\n    sleep(0.5)\n';
export const blankFiles = (board: Board, lang: Lang) => ({ [mainFile(lang)]: lang === 'python' ? BLANK_PYTHON : BLANK[board] });

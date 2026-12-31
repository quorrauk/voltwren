import { BOARDS } from '../model/boards';
import { strip } from '../model/code';
import { lightsOn } from '../model/parts';
import { showCpp, SHOW_FILE, showPython, type Show } from '../model/show';
import type { Project } from '../model/types';
import { addCalls } from './calls';

const LIBRARY = 'adafruit/Adafruit NeoPixel@1.15.6';
/** The pin a new strip goes on. */
export const showPin = (p: Project): string => {
  const b = BOARDS[p.meta.board], used = new Set(p.wiring.parts.flatMap((x) => Object.values(x.pins)));
  return b.pins.find((q) => q.output && !q.care && !used.has(q.id) && q.id !== b.i2c.sda && q.id !== b.i2c.scl)?.id ?? b.pins.find((q) => q.output)!.id;
};
/** True when the person's own code already runs a strip, because two lots of code can't share one. */
export const ownStrip = (files: Record<string, string>) =>
  /\bAdafruit_NeoPixel\b|\bNeoPixel\s*\(/.test(strip(files['main.ino'] ?? files['main.py'] ?? '', files['main.py'] === undefined ? 'cpp' : 'python'));

/** Puts a show into a project: the code, the library and the strip in the wiring. Null if the code has no place for it. */
export function addShow(p: Project, s: Show): Pick<Project, 'files' | 'wiring' | 'meta'> | null {
  const lights = s.steps[0]!.lights.length;
  let files: Record<string, string> | null;
  if (p.meta.lang === 'cpp') files = addCalls(p.files, { header: SHOW_FILE.cpp, text: showCpp(s), setup: 'startShow();  // the light show', loop: 'playShow();  // moves the light show on', sign: 'playShow' });
  else {
    const code = p.files['main.py'] ?? '';
    files = { ...p.files, [SHOW_FILE.python]: showPython(s) };
    if (!/\bplay_show\s*\(/.test(strip(code, 'python'))) {
      const m = /^while (?:True|1)\s*:[^\S\n]*(?:#.*)?\n(\s+)/m.exec(code);
      if (!m) return null;
      const at = m.index + m[0].length;
      files['main.py'] = `from lightshow import play_show\n${code.slice(0, at)}play_show()  # moves the light show on\n${m[1]!.replace(/^.*\n/s, '')}${code.slice(at)}`;
    }
  }
  if (!files) return null;
  const have = p.wiring.parts.find((x) => x.kind === 'strip' && x.pins.signal === s.pin);
  const parts = have ? p.wiring.parts.map((x) => (x === have && lightsOn(x) !== lights ? { ...x, options: { ...x.options, lights: String(lights) } } : x))
    : [...p.wiring.parts, { id: 'show-strip', kind: 'strip', name: 'Light show strip', pins: { signal: s.pin }, options: { lights: String(lights) } }];
  const libs = p.meta.lang === 'cpp' && !p.meta.libs.some((l) => /Adafruit NeoPixel@/.test(l)) ? [...p.meta.libs, LIBRARY] : p.meta.libs;
  return { files, wiring: { parts }, meta: { ...p.meta, libs } };
}

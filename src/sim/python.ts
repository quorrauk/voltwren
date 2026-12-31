// Runs a MicroPython program. Used by the worker, and directly by the tests.
import { colours, show, Wires } from './devices';
import { boardModule, MEMORY_BYTES, writeInputs, type Clock, type Events } from './memory';
import type { Pins, Run, Shown, Step } from './types';

interface Mp {
  registerJsModule(name: string, module: object): void;
  runPython(code: string): unknown;
  FS: { writeFile(path: string, text: string): void };
}
export type Loader = (o: object) => Promise<Mp>;

export interface Setup {
  load: Loader;
  url?: string;
  boardPy: string;
  files: Record<string, string>;
  out: (line: string) => void;
}

/** Gets MicroPython ready. The returned function runs the program and gives its error, or null. */
export async function preparePython(s: Setup, mem: Int32Array, clock: Clock, wires: Wires, on: Events, before?: () => void): Promise<() => string | null> {
  const mp = await s.load({ url: s.url, heapsize: 1024 * 1024, stdout: s.out, stderr: s.out, linebuffer: true });
  mp.registerJsModule('_voltwren', boardModule(mem, clock, wires, on));
  for (const [name, text] of Object.entries(s.files)) if (name !== 'main.py') mp.FS.writeFile('/' + name, text);
  before?.();
  mp.runPython(s.boardPy);
  return () => {
    try {
      mp.runPython(s.files['main.py'] ?? '');
      return null;
    } catch (e) {
      return String((e as Error)?.message || e).slice(0, 4000);
    }
  };
}

const OVER = 'the test run is over';

/** Runs a program as fast as it will go, in pretend time. */
export async function testPython(s: Omit<Setup, 'out'>, steps: Step[], totalMs: number, before?: () => void): Promise<Run> {
  const mem = new Int32Array(new SharedArrayBuffer(MEMORY_BYTES));
  const wires = new Wires();
  const strips: Shown['strips'] = {};
  const sample = () => ({ ms, pins: structuredClone(pins), ...show(wires, { ...strips }) }) as Run['samples'][number];
  const pins: Pins = {};
  const samples: Run['samples'] = [];
  let serial = '', ms = 0, next = 0, ready = false;
  const advance = (by: number) => {
    if (!ready) return;
    const to = ms + by;
    // Step through any wait so each moment gets its own sample and inputs change on time.
    for (;;) {
      while (next < steps.length && steps[next]!.ms <= ms) writeInputs(mem, steps[next++]!.inputs);
      const mark = (samples.length + 1) * 10;
      if (mark > to) break;
      ms = mark;
      samples.push(sample());
      if (ms >= totalMs) throw new Error(OVER);
    }
    ms = to;
  };
  const clock: Clock = {
    // Reading a pin or the clock takes a moment, so a loop with no sleep still moves time on.
    now: () => (advance(0.02), ms),
    sleep: advance,
    wait: () => advance(10),
  };
  const run = await preparePython(
    { ...s, out: (l) => void (serial.length < 100_000 && (serial += l + '\n')) }, mem, clock, wires,
    { pin: (n, level, freq, duty) => void (pins[n] = { level, freq, duty }), strip: (n, b) => void (strips[n] = colours(b, b.length / 3)) }, before,
  );
  ready = true;
  advance(0);
  const error = run();
  // The program may have finished early. What it left on the pins stays there.
  if (!error || !error.includes(OVER)) while (samples.length * 10 < totalMs) samples.push({ ...sample(), ms: (samples.length + 1) * 10 });
  return { samples, serial, error: error?.includes(OVER) ? null : error };
}

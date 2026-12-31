// Runs one MicroPython program, cut off from files, the network and the app.
import { colours, show, Wires } from './devices';
import { MOVED } from './memory';
import { preparePython, testPython, type Loader } from './python';
import type { Shown, Step } from './types';

export type PyStart =
  | { t: 'start'; mjs: string; wasm: string; boardPy: string; files: Record<string, string>; memory: SharedArrayBuffer }
  | { t: 'test'; mjs: string; wasm: string; boardPy: string; files: Record<string, string>; steps: Step[]; ms: number };

const post = self.postMessage.bind(self) as (m: unknown) => void;

/** Removes everything a program could use to reach out of here. */
function lockDown() {
  const names = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator', 'postMessage'];
  for (const name of names) {
    for (let o: object | null = self; o; o = Object.getPrototypeOf(o)) if (Object.hasOwn(o, name)) delete (o as Record<string, unknown>)[name];
    Object.defineProperty(self, name, { value: undefined, writable: false, configurable: false });
  }
}

async function start(d: PyStart) {
  const { loadMicroPython } = (await import(/* @vite-ignore */ d.mjs)) as { loadMicroPython: Loader };
  const base = { load: loadMicroPython, url: d.wasm, boardPy: d.boardPy, files: d.files };
  if (d.t === 'test') return post({ t: 'tested', run: await testPython(base, d.steps, d.ms, lockDown) });

  const mem = new Int32Array(d.memory);
  const wires = new Wires();
  let strips: Shown['strips'] = {};
  let last: Shown | null = null;
  let began = performance.now();
  let lines: string[] = [], dropped = 0, lastFlush = 0;
  const flush = () => {
    if (lines.length || dropped) post({ t: 'out', text: lines.map((l) => l + '\n').join('') + (dropped ? `(${dropped} lines skipped: the program prints too fast)\n` : ''), ms: performance.now() - began });
    lines = [];
    dropped = 0;
    lastFlush = performance.now();
    const now = show(wires, strips);
    if (now.display!.join() !== last?.display!.join() || now.oled !== last?.oled || now.strips !== last?.strips) post({ t: 'shown', shown: (last = now) });
  };
  const run = await preparePython(
    { ...base, out: (l) => { if (lines.length < 500) lines.push(String(l).slice(0, 2000)); else dropped++; if (performance.now() - lastFlush > 50) flush(); } },
    mem,
    {
      now: () => performance.now() - began,
      sleep: (ms) => { flush(); if (ms > 0) Atomics.wait(mem, 0, 0, ms); },
      wait: (m, slot, was) => { flush(); Atomics.wait(m, slot, was, 200); },
    },
    wires,
    { pin: (n, level, freq, duty) => post({ t: 'pin', n, level, freq, duty }), strip: (n, b) => void (strips = { ...strips, [n]: colours(b, b.length / 3) }),
      stop: (line, values) => {
        const was = Atomics.load(mem, MOVED), at = performance.now();
        flush();
        post({ t: 'at', line, values });
        Atomics.wait(mem, MOVED, was);
        began += performance.now() - at; // the program's clock stands still while it waits
      } },
    lockDown,
  );
  post({ t: 'started' });
  const error = run();
  flush();
  post(error ? { t: 'error', message: error } : { t: 'ended' });
}

self.onmessage = ({ data }: MessageEvent<PyStart>) => {
  self.onmessage = null;
  start(data).catch((e) => post({ t: 'error', message: 'The simulator could not start: ' + e }));
};

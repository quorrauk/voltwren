// Runs one MicroPython program, cut off from files, the network and the app.
import { PINS, STOP, LEVEL, ANALOG, DEVICE, REGS } from './shared.js';

const post = self.postMessage.bind(self);
let lines = [], dropped = 0, lastFlush = 0;
function flush() {
  if (lines.length || dropped) post({ t: 'out', lines, dropped });
  lines = []; dropped = 0; lastFlush = performance.now();
}
function out(line) {
  if (lines.length < 500) lines.push(String(line).slice(0, 2000)); else dropped++;
  if (performance.now() - lastFlush > 50) flush();
}

// Anything a program could use to reach out of here.
function lockDown() {
  const names = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport',
    'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator'];
  for (const name of names) {
    for (let o = self; o; o = Object.getPrototypeOf(o)) {
      if (Object.hasOwn(o, name)) delete o[name];
    }
    Object.defineProperty(self, name, { value: undefined, writable: false, configurable: false });
  }
}

async function run(data) {
  const mem = new Int32Array(data.memory);
  const started = performance.now();
  const { loadMicroPython } = await import(data.base + 'vendor/micropython.mjs');
  const mp = await loadMicroPython({
    url: data.base + 'vendor/micropython.wasm', heapsize: 1024 * 1024, stdout: out, stderr: out, linebuffer: true,
  });
  const boot = await (await fetch(data.base + 'sim/board.py')).text();
  lockDown();

  mp.registerJsModule('_voltwren', {
    out: (gpio, level) => post({ t: 'pin', gpio, level }),
    pwm: (gpio, freq, duty) => post({ t: 'pwm', gpio, freq, duty }),
    level: (gpio) => mem[LEVEL + gpio],
    analog: (gpio) => mem[ANALOG + gpio],
    device: (addr) => mem[DEVICE + addr],
    reg: (addr, r) => mem[REGS + addr * 256 + (r & 255)],
    set_reg: (addr, r, v) => { mem[REGS + addr * 256 + (r & 255)] = v & 255; },
    sleep: (ms) => { flush(); if (ms > 0) Atomics.wait(mem, STOP, 0, ms); },
  });
  try {
    mp.runPython(boot);
    post({ t: 'started', ms: Math.round(performance.now() - started) });
    mp.runPython(data.code);
    flush(); post({ t: 'ended' });
  } catch (e) {
    flush(); post({ t: 'error', message: String(e.message || e).slice(0, 4000) });
  }
}

self.onmessage = ({ data }) => {
  self.onmessage = null;
  run(data).catch((e) => post({ t: 'error', message: 'The simulator could not start: ' + e }));
};

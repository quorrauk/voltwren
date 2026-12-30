// Starts and stops the three simulators, and makes them look the same to the screens.
import mjsUrl from '@micropython/micropython-webassembly-pyscript/micropython.mjs?url';
import wasmUrl from '@micropython/micropython-webassembly-pyscript/micropython.wasm?url';
import { core, sentence, type SimInput } from '../bridge';
import boardPy from './board.py?raw';
import { Lcd } from './lcd';
import { MEMORY_BYTES, typeText, writeInputs } from './memory';
import pythonWorker from './python.worker?worker&url';
import type { Inputs, Pins, Run, Step } from './types';
import { DISPLAY_ADDRESS } from './types';
import unoWorker from './uno.worker?worker&url';

export interface Hear {
  started(): void;
  state(pins: Pins, display: [string, string] | null): void;
  /** Text the program printed, with its time in ms where the simulator knows it. */
  text(t: string, ms?: number): void;
  /** `error` is the program's own message, or null if it finished or was stopped. */
  ended(error: string | null): void;
}
export interface Engine {
  set(i: Inputs): void;
  type(text: string): void;
  stop(): void;
}

const full = (url: string) => new URL(url, document.baseURI).href;

/** A worker made from a blob inherits this page's security policy, so its program can't reach the internet. */
function isolated(url: string): { worker: Worker; ready: Promise<void> } {
  const blob = URL.createObjectURL(new Blob([`import ${JSON.stringify(full(url))}; self.postMessage({ t: 'loaded' });`], { type: 'text/javascript' }));
  const worker = new Worker(blob, { type: 'module' });
  const ready = new Promise<void>((ok, no) => {
    const slow = setTimeout(() => no(new Error('The simulator did not start.')), 20_000);
    worker.onerror = () => no(new Error('The simulator could not start.'));
    worker.onmessage = ({ data }) => {
      if (data?.t !== 'loaded') return;
      clearTimeout(slow);
      URL.revokeObjectURL(blob);
      ok();
    };
  });
  return { worker, ready };
}

export function startUno(hex: string, inputs: Inputs, hear: Hear): Engine {
  const { worker, ready } = isolated(unoWorker);
  let now = inputs, over = false;
  const stop = (e: string | null) => {
    if (over) return;
    over = true;
    worker.terminate();
    hear.ended(e);
  };
  ready.then(() => {
    if (over) return;
    worker.onmessage = ({ data: m }) => {
      if (over) return;
      if (m.t === 'started') hear.started();
      else if (m.t === 'state') {
        hear.state(m.pins, m.display);
        if (m.text) hear.text(String(m.text), m.ms);
      } else if (m.t === 'error') stop(String(m.message));
    };
    worker.postMessage({ t: 'start', hex, inputs: now });
  }, (e) => stop(sentence(e)));
  return { set: (i) => { now = i; worker.postMessage({ t: 'inputs', inputs: i }); }, type: (text) => worker.postMessage({ t: 'type', text }), stop: () => stop(null) };
}

export function startPython(files: Record<string, string>, inputs: Inputs, hear: Hear): Engine {
  const { worker, ready } = isolated(pythonWorker);
  const memory = new SharedArrayBuffer(MEMORY_BYTES);
  const mem = new Int32Array(memory);
  writeInputs(mem, inputs);
  const pins: Pins = {};
  let display: [string, string] | null = null, over = false, dirty = false;
  const show = () => {
    dirty = false;
    if (!over) hear.state({ ...pins }, display);
  };
  const stop = (e: string | null) => {
    if (over) return;
    over = true;
    worker.terminate();
    hear.ended(e);
  };
  ready.then(() => {
    if (over) return;
    worker.onmessage = ({ data: m }) => {
      if (over || !m) return;
      if (m.t === 'started') hear.started();
      else if (m.t === 'out') hear.text(String(m.text), m.ms);
      else if (m.t === 'pin') pins[m.n] = { level: m.level, freq: m.freq, duty: m.duty };
      else if (m.t === 'display') display = m.lines;
      else if (m.t === 'error') return stop(String(m.message));
      else if (m.t === 'ended') return stop(null);
      if (!dirty) {
        dirty = true;
        requestAnimationFrame(show);
      }
    };
    worker.postMessage({ t: 'start', mjs: full(mjsUrl), wasm: full(wasmUrl), boardPy, files, memory });
  }, (e) => stop(sentence(e)));
  return { set: (i) => writeInputs(mem, i), type: (t) => typeText(mem, t), stop: () => stop(null) };
}

/** What the ESP32 program needs to hear, leaving out anything that hasn't changed. */
export function esp32Lines(i: Inputs, was: Map<string, string>): SimInput[] {
  const all: [string, SimInput][] = [];
  for (let n = 0; n < 40; n++) {
    const missing = (n >= 6 && n <= 11) || n === 20 || n === 24 || (n >= 28 && n <= 31);
    if (missing || i.sonar.some((s) => s.echo === n)) continue;
    // The simulator doesn't model pull-ups, and an idle pin with one reads 1.
    all.push([`p${n}`, { t: 'pin', gpio: n, level: i.levels[n] !== 0 }]);
    if (n >= 32) all.push([`a${n}`, { t: 'adc', gpio: n, value: Math.max(0, Math.min(4095, Math.round(((i.volts[n] ?? 0) / 3.3) * 4095))) }]);
  }
  if (i.sonar[0]) all.push(['s', { t: 'sonar', ...i.sonar[0] }]);
  if (i.display) all.push(['d', { t: 'i2c', addr: DISPLAY_ADDRESS, reg: 0, bytes: [0] }]);
  return all.filter(([k, v]) => {
    const text = JSON.stringify(v);
    if (was.get(k) === text) return false;
    was.set(k, text);
    return true;
  }).map(([, v]) => v);
}

export function startEsp32(slug: string, inputs: Inputs, hear: Hear): Engine {
  const pins: Pins = {}, lcd = new Lcd(), was = new Map<string, string>();
  let over = false, dirty = false, up = false, now = inputs;
  const pwm = new Set<number>();
  const send = (i: Inputs) => {
    now = i;
    const lines = up ? esp32Lines(i, was) : [];
    if (lines.length) core.simSend(lines).catch(() => {});
  };
  const end = (e: string | null) => {
    if (over) return;
    over = true;
    hear.ended(e);
  };
  core.simStart(slug, (kind, text) => {
    if (over) return;
    if (kind === 'serial') return hear.text(text);
    if (kind === 'end') return end('The simulator stopped by itself.');
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (m.e === 'pin' && !pwm.has(m.gpio)) pins[m.gpio] = { level: m.v ? 1 : 0, freq: 0, duty: m.v ? 1 : 0 };
    else if (m.e === 'pwm') {
      if (m.freq) pwm.add(m.gpio); else pwm.delete(m.gpio);
      pins[m.gpio] = { level: m.duty > 0 ? 1 : 0, freq: m.duty > 0 && m.duty < 1 ? m.freq : 0, duty: m.duty };
    } else if (m.e === 'i2cw' && m.addr === DISPLAY_ADDRESS) lcd.write(m.b);
    if (!dirty) {
      dirty = true;
      requestAnimationFrame(() => {
        dirty = false;
        if (!over) hear.state({ ...pins }, lcd.lines());
      });
    }
  }).then(() => { up = true; send(now); hear.started(); }, (e) => end(sentence(e)));
  return { set: send, type: (text) => void core.simSend([{ t: 'serial', text }]).catch(() => {}), stop: () => { core.simStop(); end(null); } };
}

/** Runs a lesson's test. A worker that takes too long is stopped. */
export async function runTest(what: { hex: string } | { files: Record<string, string> }, steps: Step[], ms: number): Promise<Run> {
  const { worker, ready } = isolated('hex' in what ? unoWorker : pythonWorker);
  try {
    await ready;
    return await new Promise<Run>((ok, no) => {
      setTimeout(() => no(new Error('Your program got stuck. Look for a loop that never ends or never waits.')), 45_000);
      worker.onmessage = ({ data: m }) => (m.t === 'tested' ? ok(m.run) : m.t === 'error' && no(new Error(m.message)));
      worker.postMessage('hex' in what ? { t: 'test', hex: what.hex, steps, ms } : { t: 'test', mjs: full(mjsUrl), wasm: full(wasmUrl), boardPy, files: what.files, steps, ms });
    });
  } finally {
    worker.terminate();
  }
}

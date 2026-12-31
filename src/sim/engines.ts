// Starts and stops the three simulators, and makes them look the same to the screens.
import mjsUrl from '@micropython/micropython-webassembly-pyscript/micropython.mjs?url';
import wasmUrl from '@micropython/micropython-webassembly-pyscript/micropython.wasm?url';
import { core, sentence, type SimInput } from '../bridge';
import boardPy from './board.py?raw';
import { colours, show, Wires } from './devices';
import { MEMORY_BYTES, pauseProgram, typeText, writeInputs } from './memory';
import pythonWorker from './python.worker?worker&url';
import type { Inputs, Pins, Run, Shown, Step } from './types';
import { pythonStops, readStop, realLines, takeStops, type At, type Stepped } from '../model/steps';
import { DARK, DISPLAY_ADDRESS, MOTION_ADDRESS, OLED_ADDRESS } from './types';
import unoWorker from './uno.worker?worker&url';
import { moveInputs } from './world';

export interface Hear {
  started(): void;
  state(pins: Pins, shown: Shown): void;
  /** Text the program printed, with its time in ms where the simulator knows it. */
  text(t: string, ms?: number): void;
  /** The program is waiting at this line. */
  at(at: At): void;
  /** `error` is the program's own message, or null if it finished or was stopped. */
  ended(error: string | null): void;
}
export interface Engine {
  set(i: Inputs): void;
  type(text: string): void;
  /** Makes a program with stops wait at its next line, or lets it carry on. Waiting already? Then it moves on one line. */
  pause(on: boolean): void;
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

export function startUno(hex: string, inputs: Inputs, hear: Hear, steps: Stepped | null = null): Engine {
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
        hear.state(m.pins, m.shown);
        if (m.text) hear.text(String(m.text), m.ms);
      } else if (m.t === 'at') {
        const at = steps && readStop(String(m.raw), steps);
        if (at) hear.at(at);
      } else if (m.t === 'error') stop(String(m.message));
    };
    worker.postMessage({ t: 'start', hex, inputs: now, paused: !!steps });
  }, (e) => stop(sentence(e)));
  return { set: (i) => { now = i; worker.postMessage({ t: 'inputs', inputs: i }); }, type: (text) => worker.postMessage({ t: 'type', text }), pause: (on) => worker.postMessage({ t: 'pause', on }), stop: () => stop(null) };
}

export function startPython(files: Record<string, string>, inputs: Inputs, hear: Hear, stepping = false): Engine {
  const made = stepping ? pythonStops(files['main.py'] ?? '') : null;
  if (made) files = { ...files, 'main.py': made.code };
  const { worker, ready } = isolated(pythonWorker);
  const memory = new SharedArrayBuffer(MEMORY_BYTES);
  const mem = new Int32Array(memory);
  writeInputs(mem, inputs);
  if (made) pauseProgram(mem, true);
  const pins: Pins = {};
  let shown = DARK, over = false, dirty = false;
  const tell = () => {
    dirty = false;
    if (!over) hear.state({ ...pins }, shown);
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
      else if (m.t === 'shown') shown = m.shown;
      else if (m.t === 'at') hear.at({ file: 'main.py', line: Number(m.line), values: String(m.values).split('\x1e').filter(Boolean).map((v) => v.split('\x1f') as [string, string]) });
      else if (m.t === 'error') return stop(made ? realLines(String(m.message), made.lines) : String(m.message));
      else if (m.t === 'ended') return stop(null);
      if (!dirty) {
        dirty = true;
        requestAnimationFrame(tell);
      }
    };
    worker.postMessage({ t: 'start', mjs: full(mjsUrl), wasm: full(wasmUrl), boardPy, files, memory });
  }, (e) => stop(sentence(e)));
  return { set: (i) => writeInputs(mem, i), type: (t) => typeText(mem, t), pause: (on) => pauseProgram(mem, on), stop: () => stop(null) };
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
  if (i.oled) all.push(['o', { t: 'i2c', addr: OLED_ADDRESS, reg: 0, bytes: [0] }]);
  return all.filter(([k, v]) => {
    const text = JSON.stringify(v);
    if (was.get(k) === text) return false;
    was.set(k, text);
    return true;
  }).map(([, v]) => v);
}

/** Two pins an original ESP32 has inside but no board brings out. A program with stops looks at them. */
const ASK = 37, MOVE = 38;
/** `standIn` says which simulator pin plays each of the board's pins, when they differ. */
export function startEsp32(slug: string, standIn: Record<number, number> | null, inputs: Inputs, hear: Hear, steps: Stepped | null = null, second = false): Engine {
  const pins: Pins = {}, wires = new Wires(), was = new Map<string, string>(), { motion } = wires;
  const back = standIn && Object.fromEntries(Object.entries(standIn).map(([mine, its]) => [its, Number(mine)]));
  const pwm = new Set<number>();
  let strips: Shown['strips'] = {};
  let rest = '', moved = false;
  let over = false, dirty = false, up = false, asleep = true, now = inputs;
  const send = (i: Inputs) => {
    now = i;
    if (!up) return;
    const lines = esp32Lines(moveInputs(i, standIn), was).filter((x) => !(steps && x.t === 'pin' && (x.gpio === ASK || x.gpio === MOVE)));
    if (i.motion) {
      const from = asleep ? 0 : 0x3a;
      motion.set(i.motion);
      const bytes = [...motion.reg.subarray(from, asleep ? 128 : 0x49)], text = bytes.join();
      if (was.get('m') !== text) lines.push({ t: 'i2c', addr: MOTION_ADDRESS, reg: from, bytes });
      was.set('m', text);
      asleep = false;
    }
    if (lines.length) core.simSend(second, lines).catch(() => {});
  };
  /** The simulator keeps a sensor's memory itself, so it needs new readings when the program changes the sensor's settings. */
  const wrote = (m: { addr: number; start: number; hex: string }) => {
    const bytes = (m.hex.match(/../g) ?? []).map((x) => parseInt(x, 16));
    if (m.start) wires.start(m.addr, now);
    bytes.forEach((b) => wires.write(b));
    if (m.addr !== MOTION_ADDRESS || !m.start || bytes.length < 2) return;
    // Writing 80 to this one starts the sensor again.
    if (bytes[0]! <= 0x6b && bytes[0]! + bytes.length - 2 >= 0x6b && bytes[0x6c - bytes[0]!]! & 0x80) asleep = true;
    send(now);
  };
  const end = (e: string | null) => {
    if (over) return;
    over = true;
    hear.ended(e);
  };
  const pause = (on: boolean) => {
    moved = !moved;
    core.simSend(second, [{ t: 'pin', gpio: ASK, level: !on }, { t: 'pin', gpio: MOVE, level: moved }]).catch(() => {});
  };
  core.simStart(second, slug, (kind, text) => {
    if (over) return;
    if (kind === 'serial') {
      if (!steps) return hear.text(text);
      const got = takeStops(rest + text);
      rest = got.rest;
      if (got.text) hear.text(got.text);
      const at = got.stops.length ? readStop(got.stops.at(-1)!, steps) : null;
      return void (at && hear.at(at));
    }
    if (kind === 'end') return end('The simulator stopped by itself.');
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (back && m.gpio !== undefined) {
      if (back[m.gpio] === undefined) return;
      m.gpio = back[m.gpio];
    }
    if (m.e === 'pin' && !pwm.has(m.gpio)) pins[m.gpio] = { level: m.v ? 1 : 0, freq: 0, duty: m.v ? 1 : 0 };
    else if (m.e === 'pwm') {
      if (m.freq) pwm.add(m.gpio); else pwm.delete(m.gpio);
      pins[m.gpio] = { level: m.duty > 0 ? 1 : 0, freq: m.duty > 0 && m.duty < 1 ? m.freq : 0, duty: m.duty };
    } else if (m.e === 'i2cw') wrote(m);
    else if (m.e === 'leds') {
      const lights = now.strips.find((s) => s.pin === m.gpio)?.lights;
      if (lights) strips = { ...strips, [m.gpio]: colours(m.hex.match(/../g).map((x: string) => parseInt(x, 16)), lights, strips[m.gpio]) };
    }
    if (!dirty) {
      dirty = true;
      requestAnimationFrame(() => {
        dirty = false;
        if (!over) hear.state({ ...pins }, show(wires, strips));
      });
    }
  }).then(() => { up = true; if (steps) core.simSend(second, [{ t: 'pin', gpio: ASK, level: false }, { t: 'pin', gpio: MOVE, level: false }]).catch(() => {}); send(now); hear.started(); }, (e) => end(sentence(e)));
  return { set: send, type: (text) => void core.simSend(second, [{ t: 'serial', text }]).catch(() => {}), pause, stop: () => { core.simStop(second); end(null); } };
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

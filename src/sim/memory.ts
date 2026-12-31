// Memory shared by the screen and a running MicroPython program. Whole numbers only.
import type { Wires } from './devices';
import { DISPLAY_ADDRESS, MOTION_ADDRESS, type Inputs } from './types';

const PINS = 40;
const STOP = 0; // an unused slot the program sleeps on
const LEVEL = 1; // what drives each pin: 0, 1, or 2 for nothing
const ANALOG = LEVEL + PINS; // 0 to 4095
const DISPLAY = ANALOG + PINS;
const OLED = DISPLAY + 1;
const MOTION = OLED + 1; // 1 if there is one, then its tilts and its turning
const SONAR = MOTION + 4; // trig, echo, mm + 1
const TYPED = SONAR + 12; // how many letters have been typed since the start
/** 1 while the program should wait at each stop, and a count that goes up to let it move on one. */
export const PAUSED = TYPED + 1, MOVED = TYPED + 2;
const RING = TYPED + 3;
const RING_SIZE = 1024;
export const MEMORY_BYTES = (RING + RING_SIZE) * 4;

export function writeInputs(mem: Int32Array, i: Inputs) {
  for (let n = 0; n < PINS; n++) {
    mem[LEVEL + n] = i.levels[n] ?? 2;
    mem[ANALOG + n] = Math.max(0, Math.min(4095, Math.round(((i.volts[n] ?? 0) / 3.3) * 4095)));
  }
  mem[DISPLAY] = i.display ? 1 : 0;
  mem[OLED] = i.oled ? 1 : 0;
  mem.set(i.motion ? [1, i.motion.forward, i.motion.side, i.motion.turn] : [0, 0, 0, 0], MOTION);
  for (let s = 0; s < 4; s++) {
    const x = i.sonar[s];
    mem.set(x ? [x.trig, x.echo, x.mm + 1] : [0, 0, 0], SONAR + s * 3);
  }
}
export function typeText(mem: Int32Array, text: string) {
  for (const b of new TextEncoder().encode(text)) mem[RING + (Atomics.add(mem, TYPED, 1) % RING_SIZE)] = b;
  Atomics.notify(mem, TYPED);
}

export function pauseProgram(mem: Int32Array, on: boolean) {
  Atomics.store(mem, PAUSED, on ? 1 : 0);
  Atomics.add(mem, MOVED, 1);
  Atomics.notify(mem, MOVED);
}

export interface Clock {
  now(): number;
  sleep(ms: number): void;
  /** Waits until something is typed. */
  wait(mem: Int32Array, slot: number, was: number): void;
}
export interface Events {
  pin(n: number, level: 0 | 1, freq: number, duty: number): void;
  /** The bytes a program sent to a colour strip. */
  strip(pin: number, bytes: number[]): void;
  /** The program has reached a line. Returns when it may go on. */
  stop?(line: number, values: string): void;
}

/** The module that `board.py` calls. Nothing else is shared with the program. */
export function boardModule(mem: Int32Array, clock: Clock, wires: Wires, on: Events) {
  const pull: Record<number, number> = {};
  let read = 0;
  /** Starts an I2C message, with the sensor's readings brought up to date. */
  const start = (a: number, writing: boolean) => {
    const [has, forward, side, turn] = mem.subarray(MOTION, MOTION + 4) as unknown as [number, number, number, number];
    if (has && a === MOTION_ADDRESS) wires.motion.set({ forward, side, turn });
    return wires.start(a, { display: mem[DISPLAY] === 1, oled: mem[OLED] === 1, motion: has ? { forward, side, turn } : null }, writing);
  };
  const level = (n: number) => {
    const v = mem[LEVEL + n];
    return v === 2 ? (pull[n] === 2 ? 1 : 0) : v;
  };
  return {
    DISPLAY: DISPLAY_ADDRESS,
    start,
    send: (b: number) => wires.write(b & 255),
    take: () => wires.read(),
    strip: (n: number, bytes: string) => on.strip(n, (bytes.match(/../g) ?? []).map((x) => parseInt(x, 16))),
    now: () => clock.now(),
    sleep: (ms: number) => clock.sleep(ms),
    mode: (n: number, _mode: number, p: number) => void (pull[n] = p),
    out: (n: number, v: 0 | 1) => on.pin(n, v, 0, v),
    pwm: (n: number, freq: number, duty: number) => on.pin(n, duty > 0 ? 1 : 0, duty > 0 && duty < 65535 ? freq : 0, duty / 65535),
    level: (n: number) => (clock.now(), level(n)),
    analog: (n: number) => (clock.now(), mem[ANALOG + n]),
    pulse: (n: number, want: number, timeout: number) => {
      for (let s = 0; s < 4; s++) {
        const [, echo, mm] = mem.subarray(SONAR + s * 3, SONAR + s * 3 + 3);
        if (mm && echo === n && want === 1) {
          const us = mm - 1 > 4000 ? 38_000 : Math.round((mm - 1) * 5.8);
          clock.sleep(Math.min(us, timeout) / 1000);
          return us > timeout ? -1 : us;
        }
      }
      clock.sleep(timeout / 1000);
      return -2;
    },
    typed: () => {
      const line: number[] = [];
      for (;;) {
        const have = Atomics.load(mem, TYPED);
        while (read < have) {
          const b = mem[RING + (read++ % RING_SIZE)]!;
          if (b === 10) return new TextDecoder().decode(new Uint8Array(line));
          if (b !== 13) line.push(b);
        }
        clock.wait(mem, TYPED, have);
      }
    },
    paused: () => Atomics.load(mem, PAUSED) === 1,
    stop: (line: number, values: string) => on.stop?.(line, values),
    STOP,
  };
}

// An Arduino Uno that runs the real compiled program, built on avr8js (MIT).
import {
  adcConfig, AVRADC, AVREEPROM, AVRIOPort, avrInstruction, AVRSPI, AVRTimer, AVRTWI, AVRUSART, AVRWatchdog, AVRClock, clockConfig, CPU, EEPROMMemoryBackend, eepromConfig,
  portBConfig, portCConfig, portDConfig, spiConfig, timer0Config, timer1Config, timer2Config, twiConfig, usart0Config, watchdogConfig, PinState as Avr,
} from 'avr8js';
import { colours, show, Wires } from './devices';
import { NO_INPUTS, type Inputs, type Pins, type Run, type Shown, type Step } from './types';

const HZ = 16_000_000;
/** Two spare registers in the chip. A program with stops looks at one, and writes to the other. */
const ASK = 0x3e, TELL = 0x4b;

/** Reads Intel HEX. Checks every line, because a bad file must not run as a different program. */
export function readHex(hex: string): Uint16Array {
  const bytes = new Uint8Array(32768).fill(255);
  for (const line of hex.split(/\r?\n/)) {
    if (!line) continue;
    if (!/^:([0-9a-f]{2}){5,}$/i.test(line)) throw new Error('The compiled program is damaged.');
    const b = Array.from(line.slice(1).matchAll(/../g), (m) => parseInt(m[0], 16));
    if (b.reduce((x, y) => x + y, 0) % 256 !== 0 || b.length !== b[0]! + 5) throw new Error('The compiled program is damaged.');
    if (b[3] === 1) break;
    if (b[3] !== 0) continue;
    const at = b[1]! * 256 + b[2]!;
    if (at + b[0]! > 32256) throw new Error('This program is too big for an Uno.');
    bytes.set(b.slice(4, -1), at);
  }
  return new Uint16Array(bytes.buffer);
}

/** One colour strip: the bits since the last pause, and when its wire last changed. */
interface Line { lights: number; bits: number; bytes: Uint8Array; rise: number; fall: number; level: 0 | 1; now?: Uint8Array }
/** In clock ticks: a pulse longer than this is a 1, and a pause longer than this starts the strip again. */
const LONG = 10, PAUSE = 640;

interface Edge { rise: number; fall: number; period: number; high: number; level: 0 | 1 }

export class Uno {
  readonly cpu: CPU;
  private ports: AVRIOPort[];
  private adc: AVRADC;
  private usart: AVRUSART;
  private edges: (Edge | undefined)[] = [];
  private inputs: Inputs = NO_INPUTS;
  private held: boolean[] = [];
  private rx: number[] = [];
  private waiting = false;
  private wires = new Wires();
  private lines = new Map<number, Line>();
  onSerial: (byte: number) => void = () => {};
  /** Gets what the program says at each stop, when it was built with stops. */
  onStop: (raw: string) => void = () => {};
  private halted = false;
  private said = '';

  constructor(hex: string) {
    const cpu = (this.cpu = new CPU(readHex(hex), 2048));
    this.ports = [new AVRIOPort(cpu, portDConfig), new AVRIOPort(cpu, portBConfig), new AVRIOPort(cpu, portCConfig)];
    for (const t of [timer0Config, timer1Config, timer2Config]) new AVRTimer(cpu, t);
    const clock = new AVRClock(cpu, HZ, clockConfig);
    new AVRWatchdog(cpu, watchdogConfig, clock);
    new AVRSPI(cpu, spiConfig, HZ);
    new AVREEPROM(cpu, new EEPROMMemoryBackend(1024), eepromConfig);
    this.adc = new AVRADC(cpu, adcConfig);
    this.usart = new AVRUSART(cpu, usart0Config, HZ);
    // avr8js forgets that it is ready to send when a program calls Serial.begin() a second time. A real chip doesn't.
    const settings = cpu.writeHooks[usart0Config.UCSRA]!, READY = 0xa0;
    cpu.writeHooks[usart0Config.UCSRA] = (value, old, at, mask) => {
      settings(value, old, at, mask);
      cpu.data[usart0Config.UCSRA]! |= old & READY;
      return true;
    };
    this.usart.onByteTransmit = (b) => this.onSerial(b);
    this.usart.onRxComplete = () => {
      this.waiting = false;
      this.feed();
    };
    const twi = new AVRTWI(cpu, twiConfig, HZ);
    twi.eventHandler = {
      start: () => twi.completeStart(),
      stop: () => twi.completeStop(),
      connectToSlave: (addr, write) => twi.completeConnect(this.wires.start(addr, this.inputs, write)),
      writeByte: (b) => {
        this.wires.write(b);
        twi.completeWrite(true);
      },
      readByte: () => twi.completeRead(this.wires.read()),
    };
    this.ports.forEach((port, p) => port.addListener(() => this.changed(p)));
    cpu.writeHooks[TELL] = (b) => {
      if (b === 1) this.said = '';
      else if (b !== 2) this.said += String.fromCharCode(b);
      else {
        this.halted = true;
        this.onStop(this.said);
      }
    };
  }

  /** Makes the program wait at its next stop, or lets it carry on. */
  pause(on: boolean) {
    this.cpu.data[ASK] = on ? 1 : 0;
    this.halted = false;
  }

  get ms() {
    return (this.cpu.cycles / HZ) * 1000;
  }

  private changed(p: number) {
    const port = this.ports[p]!;
    const first = [0, 8, 14][p]!;
    for (let i = 0; i < (p === 0 ? 8 : 6); i++) {
      const s = port.pinState(i);
      const n = first + i;
      if (s === Avr.Input || s === Avr.InputPullUp) {
        this.edges[n] = undefined;
        // A pull-up holds a pin at 1 unless something else drives it.
        const free = this.inputs.levels[n] === undefined && !this.inputs.sonar.some((x) => x.echo === n);
        const up = s === Avr.InputPullUp;
        if (free && this.held[n] !== up) this.drive(n, (this.held[n] = up));
        continue;
      }
      const level = s === Avr.High ? 1 : 0;
      const now = this.cpu.cycles;
      const line = this.lines.get(n);
      if (line) {
        this.colour(line, level, now);
        continue;
      }
      const e = (this.edges[n] ??= { rise: -1, fall: now, period: 0, high: 0, level: 0 });
      if (e.level === level) continue;
      e.level = level;
      if (level) {
        if (e.rise >= 0) e.period = now - e.rise;
        e.rise = now;
      } else {
        e.high = now - e.rise;
        e.fall = now;
        const s = this.inputs.sonar.find((x) => x.trig === n);
        if (s && e.high >= HZ / 125_000) this.echo(s);
      }
    }
  }

  private colour(l: Line, level: 0 | 1, now: number) {
    if (l.level === level) return;
    l.level = level;
    if (level) {
      if (now - l.fall > PAUSE) this.latch(l);
      l.rise = now;
      return;
    }
    l.fall = now;
    if (l.bits < l.bytes.length * 8) {
      const at = l.bits++;
      if (now - l.rise > LONG) l.bytes[at >> 3]! |= 128 >> (at & 7);
    }
  }
  /** After a pause, the lights take on what was sent. */
  private latch(l: Line) {
    if (l.bits >= 24) l.now = colours(l.bytes.subarray(0, l.bits >> 3), l.lights, l.now);
    l.bits = 0;
    l.bytes.fill(0);
  }

  /** The echo pin goes high for 58 millionths of a second for each cm. */
  private echo(s: Inputs['sonar'][number]) {
    const us = s.mm > 4000 ? 38_000 : s.mm * 5.8;
    this.cpu.addClockEvent(() => {
      this.drive(s.echo, true);
      this.cpu.addClockEvent(() => this.drive(s.echo, false), us * 16);
    }, 460 * 16);
  }

  private drive(n: number, high: boolean) {
    const p = n < 8 ? 0 : n < 14 ? 1 : 2;
    this.ports[p]!.setPin(n - [0, 8, 14][p]!, high);
  }

  set(inputs: Inputs) {
    this.inputs = inputs;
    if (inputs.motion) this.wires.motion.set(inputs.motion);
    for (const n of this.lines.keys()) if (!inputs.strips.some((s) => s.pin === n)) this.lines.delete(n);
    for (const { pin, lights } of inputs.strips) {
      if (this.lines.get(pin)?.lights !== lights) this.lines.set(pin, { lights, bits: 0, bytes: new Uint8Array(lights * 3), rise: 0, fall: 0, level: 0 });
    }
    const echoes = new Set(inputs.sonar.map((s) => s.echo));
    for (let n = 0; n < 20; n++) {
      if (echoes.has(n)) continue;
      this.held[n] = this.pullup(n);
      this.drive(n, inputs.levels[n] === undefined ? this.held[n]! : inputs.levels[n] === 1);
      if (n >= 14) this.adc.channelValues[n - 14] = inputs.volts[n] ?? 0;
    }
  }
  private pullup(n: number) {
    const p = n < 8 ? 0 : n < 14 ? 1 : 2;
    return this.ports[p]!.pinState(n - [0, 8, 14][p]!) === Avr.InputPullUp;
  }

  type(text: string) {
    this.rx.push(...new TextEncoder().encode(text));
    this.feed();
  }
  private feed() {
    if (this.waiting || !this.rx.length || !this.usart.rxEnable) return;
    if (this.usart.writeByte(this.rx[0]!)) {
      this.rx.shift();
      this.waiting = true;
    }
  }

  /** Runs for this long in the Uno's own time. */
  run(ms: number) {
    const cpu = this.cpu;
    const end = cpu.cycles + (ms * HZ) / 1000;
    while (cpu.cycles < end && !this.halted) {
      avrInstruction(cpu);
      cpu.tick();
    }
    this.feed();
  }

  shown(): Shown {
    const strips: Shown['strips'] = {};
    for (const [n, l] of this.lines) {
      if (l.bits && !l.level && this.cpu.cycles - l.fall > PAUSE) this.latch(l);
      if (l.now) strips[n] = l.now;
    }
    return show(this.wires, strips);
  }

  pins(): Pins {
    const out: Pins = {};
    const now = this.cpu.cycles;
    this.edges.forEach((e, n) => {
      if (!e) return;
      const last = Math.max(e.rise, e.fall);
      // Slower than about 20 a second counts as switching on and off, which the eye can follow.
      const pulsing = e.period > 0 && e.period < HZ / 20 && now - last < e.period * 1.5 + 1000;
      out[n] = pulsing ? { level: e.level, freq: HZ / e.period, duty: Math.min(1, e.high / e.period) } : { level: e.level, freq: 0, duty: e.level };
    });
    return out;
  }
}

/** Runs a program start to finish as fast as it will go, following a script of inputs. */
export function testUno(hex: string, steps: Step[], totalMs: number): Run {
  const uno = new Uno(hex);
  const bytes: number[] = [];
  uno.onSerial = (b) => bytes.length < 100_000 && bytes.push(b);
  const samples: Run['samples'] = [];
  let next = 0;
  for (let ms = 0; ms < totalMs; ms += 10) {
    while (next < steps.length && steps[next]!.ms <= ms) uno.set(steps[next++]!.inputs);
    uno.run(10);
    samples.push({ ms: ms + 10, pins: uno.pins(), ...uno.shown() } as Run['samples'][number]);
  }
  return { samples, serial: new TextDecoder().decode(new Uint8Array(bytes)), error: null };
}

import { BOARDS, pinInfo, wifiClash } from './boards';
import { findPins, strip } from './code';
import { drawOf, kindOf, lightsOn, partVolts, powerPin } from './parts';
import { goodOhms, ledMilliamps, ledOhms, ledVerdict, ohmsText } from './sums';
import type { Part, Project } from './types';

export interface Warning {
  /** danger: could damage something. fix: won't work. care: worth knowing. */
  level: 'danger' | 'fix' | 'care';
  text: string;
  part?: string;
}

/** Looks over the wiring and compares it with the code. */
export function check(p: Pick<Project, 'files' | 'wiring' | 'meta'>): Warning[] {
  const { board, lang } = p.meta;
  const info = BOARDS[board];
  const out: Warning[] = [];
  const add = (level: Warning['level'], text: string, part?: Part) => out.push({ level, text, part: part?.id });
  const used = findPins(p);
  const code = Object.entries(p.files).filter(([f]) => f !== 'notes.txt').map(([, t]) => t).map((t) => strip(t, lang)).join('\n');
  const wifi = /\bWiFi\b|\bnetwork\b/.test(code);
  const taken = new Map<string, Part>();

  for (const part of p.wiring.parts) {
    const k = kindOf(part.kind);
    const volts = partVolts(part, board);
    for (const t of k.terminals) {
      const id = part.pins[t.key];
      if (!id) {
        add('fix', `${part.name}: choose a pin for "${t.label}".`, part);
        continue;
      }
      const pin = pinInfo(board, id);
      if (!pin) {
        add('fix', `${part.name}: the ${info.name} has no pin ${id}.`, part);
        continue;
      }
      const other = taken.get(id);
      if (other && t.needs !== 'i2c') add('fix', `${part.name} and ${other.name} both use pin ${id}. Move one of them.`, part);
      taken.set(id, part);
      const sends = t.needs === 'in' || t.needs === 'analog' || t.needs === 'any' || t.needs === 'i2c';
      if (sends && k.power !== 'none' && (Number(part.options?.gives) || volts) > info.volts + 0.4) {
        const how = part.kind === 'distance' || part.kind === 'display'
          ? 'Use a 3.3 V version, or put two resistors between them.'
          : part.kind === 'oled' || part.kind === 'motion' ? 'Join its VCC to 3V3 instead, and set it to 3.3 V here.'
          : 'Lower the voltage before it reaches the pin.';
        add('danger', `Stop before you plug this in. ${part.name} sends ${volts} V into pin ${id}, and the ${info.name} can only take ${info.volts} V. It could kill the board. ${how}`, part);
      }
      if (t.needs === 'analog' && !pin.analog) add('fix', `${part.name}: pin ${id} can't read a changing value. Use ${board === 'esp32' ? 'one of 32 to 39' : `one of ${info.pins.filter((q) => q.analog).map((q) => q.id).join(', ')}`}.`, part);
      if (t.needs === 'out' && !pin.output) add('fix', `${part.name}: pin ${id} can only listen, so it can't control anything. Pick another pin.`, part);
      if (part.kind === 'button' && !pin.output && board === 'esp32') add('care', `${part.name}: pin ${id} has no pull-up inside the ESP32. Add a 10 kΩ resistor to 3V3, or use another pin.`, part);
      if (t.needs === 'i2c' && lang === 'cpp' && id !== info.i2c[t.key as 'sda' | 'scl']) add('fix', `${part.name}: ${t.label} belongs on pin ${info.i2c[t.key as 'sda' | 'scl']}.`, part);
      if (pin.care) add('care', `${part.name}: ${pin.care}`, part);
      if (wifi && board === 'esp32' && t.needs === 'analog' && wifiClash(pin.n)) add('fix', `${part.name}: ${wifiClash(pin.n)}`, part);
    }
    if (part.kind === 'led') {
      const verdict = ledVerdict(part, board);
      if (!ledOhms(part)) add('danger', `${part.name} has no resistor. Without one it can burn out and harm the pin. Put a ${ohmsText(goodOhms(part, board))} resistor in line with it.`, part);
      else if (verdict.level !== 'ok') add(verdict.level, `${part.name}, with ${ohmsText(ledOhms(part))}, takes ${Math.round(ledMilliamps(part, board))} mA. ${verdict.text}`, part);
    }
    if (part.kind === 'servo') add('care', `${part.name}: one small servo is fine from the 5V pin. Two or more need their own 5 V supply, with its GND joined to the board's GND.`, part);
    if (part.kind === 'strip') {
      const most = lightsOn(part) * 60;
      const own = `Give them their own 5 V supply, with its GND joined to the board's GND`;
      if (most > 1500) add('danger', `${part.name}: ${lightsOn(part)} lights can pull ${(most / 1000).toFixed(1)} A at full white. That could burn the board's 5V pin. ${own}.`, part);
      else if (most > 500) add('care', `${part.name}: ${lightsOn(part)} lights can pull ${(most / 1000).toFixed(1)} A at full white, and a USB socket gives about 0.5 A. Keep them dim in your code. For full brightness: ${own[0]!.toLowerCase()}${own.slice(1)}.`, part);
      if (info.volts < 5) add('care', `${part.name}: the strip runs on 5 V but the ${info.name} signals at 3.3 V. That usually works with a short wire. If the colours flicker, add a 74AHCT125 chip between them.`, part);
    }
    if (volts === 12) add('danger', `${part.name} runs from 12 V. Never join that supply to the board's 5V, 3V3 or signal pins. Only the GNDs join.`, part);
  }
  if (p.wiring.parts.filter((x) => x.kind === 'servo').length > 1) add('danger', 'Two or more servos can pull more current than the board can give. Power them from their own 5 V supply.');

  // The code against the pin list.
  const wired = new Set(p.wiring.parts.flatMap((x) => Object.values(x.pins)));
  const inbuilt = info.pins.find((q) => q.n === info.led.n)?.id;
  const seen = new Set<string>();
  for (const u of used) {
    if (seen.has(u.pin) || u.how === 'maybe') continue;
    seen.add(u.pin);
    if (board === 'xiao' && u.bare) add('care', `Line ${u.line} says ${u.bare}. On a XIAO that number is the pad marked ${u.pin}${info.pins.some((q) => q.id === `D${u.bare}`) ? `, not D${u.bare}` : ''}. Write ${u.pin} in the code so it is clear.`);
    if (!wired.has(u.pin) && u.pin !== inbuilt) add('fix', `Your code uses pin ${u.pin} (line ${u.line}), but nothing is wired to it.`);
  }
  const uses = new Set(used.map((u) => u.pin));
  for (const part of p.wiring.parts) {
    const k = kindOf(part.kind);
    for (const t of k.terminals) {
      const id = part.pins[t.key];
      if (id && t.needs !== 'i2c' && used.length > 0 && !uses.has(id)) add('fix', `${part.name} is on pin ${id}, but your code never uses pin ${id}.`, part);
    }
    if (part.kind === 'button' && lang === 'cpp') {
      const mine = used.filter((u) => u.pin === part.pins.signal);
      if (mine.some((u) => u.how === 'in') && !mine.some((u) => u.how === 'pullup')) add('fix', `${part.name}: set pin ${part.pins.signal} to INPUT_PULLUP. With plain INPUT it gives random values when nobody presses it.`, part);
    }
  }
  if (info.pwm) {
    for (const u of used) {
      if (u.how === 'pwm' && !info.pwm.includes(u.pin)) add('fix', `Pin ${u.pin} can't fade with analogWrite (line ${u.line}). Use ${info.pwm.join(', ')}.`);
    }
  } else {
    for (const u of used) {
      if ((u.how === 'out' || u.how === 'pwm') && pinInfo(board, u.pin)?.output === false) add('fix', `Pin ${u.pin} can only listen (line ${u.line}). It can't be an output.`);
      if (board === 'esp32' && u.how !== 'maybe' && /^([6-9]|1[01])$/.test(u.pin)) add('danger', `Pin ${u.pin} runs the ESP32's own memory (line ${u.line}). Using it crashes the board.`);
    }
  }
  const rank = { danger: 0, fix: 1, care: 2 };
  return out.filter((w, i) => out.findIndex((x) => x.text === w.text) === i).sort((a, b) => rank[a.level] - rank[b.level]);
}

export interface ShopLine { name: string; count: number; each: number }

export function shoppingList(p: Pick<Project, 'wiring' | 'meta'>): ShopLine[] {
  const lines = new Map<string, ShopLine>();
  const add = (name: string, each: number, count = 1) => {
    const l = lines.get(name) ?? { name, each, count: 0 };
    l.count += count;
    lines.set(name, l);
  };
  add(BOARDS[p.meta.board].name, BOARDS[p.meta.board].cost);
  add('USB cable that carries data', 3);
  let wires = 0;
  for (const part of p.wiring.parts) {
    const k = kindOf(part.kind);
    add(k.kind === 'other' ? part.name : k.name, k.cost);
    if (part.kind === 'led') add(`${ohmsText(ledOhms(part) || goodOhms(part, p.meta.board))} resistor`, 0.05);
    else if (k.extra) add(k.extra, 0.05);
    wires += k.terminals.length + 1 + (powerPin(part, p.meta.board) ? 1 : 0);
  }
  if (wires) {
    add('Breadboard', 3);
    add('Pack of jumper wires', 3);
  }
  return [...lines.values()];
}

export const BATTERIES = [
  { id: 'aa4', name: '4 AA batteries', mah: 2000, note: 'Into the 5V pin only if they are rechargeable (4.8 V). Four fresh ordinary ones give 6 V, which is too much.' },
  { id: '9v', name: '9 V block', mah: 500, note: 'Into the Uno\'s round socket or VIN. It empties fast, so it suits short tests.' },
  { id: 'bank5', name: 'USB power bank, 5000 mAh', mah: 3200, note: 'Into the USB socket. Some power banks switch off when a project uses little power.' },
  { id: 'bank10', name: 'USB power bank, 10,000 mAh', mah: 6400, note: 'Into the USB socket. Some power banks switch off when a project uses little power.' },
];

/** A rough battery life in hours. `busy` is the share of the time the parts are on. */
export function batteryHours(p: Pick<Project, 'wiring' | 'files' | 'meta'>, mah: number, busy: number): { milliamps: number; hours: number } {
  const wifi = BOARDS[p.meta.board].family === 'esp32' && Object.entries(p.files).some(([f, t]) => f !== 'notes.txt' &&  /\bWiFi\b|\bnetwork\b/.test(strip(t, p.meta.lang)));
  const parts = p.wiring.parts.reduce((sum, x) => sum + drawOf(x), 0);
  const milliamps = Math.round(BOARDS[p.meta.board].draws + (wifi ? 80 : 0) + parts * busy);
  return { milliamps, hours: (mah * 0.8) / milliamps };
}

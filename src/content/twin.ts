// Live twin: the real board tells Voltwren what its pins are doing, and the bench copies it.
import { BOARDS, pinNumber } from '../model/boards';
import { strip } from '../model/code';
import type { Project } from '../model/types';
import type { Pins } from '../sim/types';
import type { Bench } from '../sim/world';
import { addCalls } from './calls';

const ANALOGUE = ['dial', 'light', 'temperature'], PLAIN = ['button', 'led'];
/** The pins worth sending: the ones whose part can be shown from a simple reading. */
const pinsOf = (p: Project) => {
  const out = new Map<string, 'a' | 'd'>();
  for (const x of p.wiring.parts) if (x.pins.signal && pinNumber(p.meta.board, x.pins.signal) >= 0 && (ANALOGUE.includes(x.kind) || PLAIN.includes(x.kind))) out.set(x.pins.signal, ANALOGUE.includes(x.kind) ? 'a' : 'd');
  return [...out];
};
/** Parts a live twin can't copy. */
export const notCopied = (p: Project) => p.wiring.parts.filter((x) => ![...ANALOGUE, ...PLAIN].includes(x.kind)).map((x) => x.name);

export const twinHeader = (p: Project) => `// twin.h: tells Voltwren what your real board's pins are doing, so the one on the screen can copy it.
// Voltwren writes this file from your pin list, and updates it when you upload. Don't change it.
// To stop using it, take startTwin() and showTwin() out of main.ino.
#pragma once
#include <Arduino.h>

struct _TwinPin { const char* name; int pin; char kind; int fade; int last; };
static _TwinPin _twinPins[] = {
${pinsOf(p).map(([id, kind]) => `  {"${id}", ${id}, '${kind}', -1, -9999},\n`).join('')}  {nullptr, 0, 0, 0, 0}  // the end of the list
};

// Remembers how bright a faded pin is, because reading the pin would only say on or off.
inline void _twinFade(int pin, int value) {
  for (_TwinPin* p = _twinPins; p->name; p++) if (p->pin == pin) p->fade = value;
  analogWrite(pin, value);
}
#define analogWrite(pin, value) _twinFade(pin, value)

inline void startTwin() {
  Serial.begin(115200);
}
// Sends what has changed, up to 20 times a second, and everything once a second.
inline void showTwin() {
  static unsigned long sent = 0, all = 0;
  unsigned long now = millis();
  if (now - sent < 50) return;
  sent = now;
  bool every = now - all >= 1000;
  if (every) all = now;
  String line;
  for (_TwinPin* p = _twinPins; p->name; p++) {
    // Readings go as 0 to 1000, and brightness as 0 to 255.
    int value = p->kind == 'a' ? (int)(analogRead(p->pin) * 1000L / ${BOARDS[p.meta.board].adcMax}) : p->fade >= 0 ? p->fade : digitalRead(p->pin);
    if (!every && abs(value - p->last) <= (p->kind == 'a' ? 8 : 0)) continue;
    p->last = value;
    if (line.length()) line += ',';
    line += p->name;
    line += p->kind == 'a' ? ':' : p->fade >= 0 ? '~' : '=';
    line += value;
  }
  if (line.length()) Serial.print("\\x05" + line + "\\x06");
}
`;

export const hasTwin = (files: Record<string, string>) => /\bshowTwin\s*\(/.test(strip(files['main.ino'] ?? '', 'cpp'));
export const addTwin = (p: Project) =>
  addCalls(p.files, { header: 'twin.h', text: twinHeader(p), setup: 'startTwin();', loop: 'showTwin();  // tells Voltwren what the pins are doing', sign: 'showTwin' });

/** Takes the reports out of what the board sent. `rest` is the start of one that hasn't all arrived. */
export function takeTwin(text: string): { text: string; reports: string[]; rest: string } {
  const reports: string[] = [];
  const clear = text.replace(/\x05([^\x05\x06]{0,300})\x06/g, (_, m: string) => (reports.push(m), ''));
  const open = clear.lastIndexOf('\x05');
  return open >= 0 && clear.length - open < 300 ? { text: clear.slice(0, open), reports, rest: clear.slice(open) } : { text: clear, reports, rest: '' };
}
/** Turns one report into what the bench shows. */
export function readTwin(p: Project, report: string): { pins: Pins; bench: Bench } {
  const pins: Pins = {}, bench: Bench = {}, board = p.meta.board, V = BOARDS[board].volts;
  for (const bit of report.split(',')) {
    const m = /^(\w{1,4})([:=~])(-?\d{1,5})$/.exec(bit), n = m ? pinNumber(board, m[1]!) : -1;
    if (!m || n < 0) continue;
    const value = Number(m[3]);
    if (m[2] !== ':') {
      const duty = Math.max(0, Math.min(1, m[2] === '~' ? value / 255 : value));
      pins[n] = { level: duty > 0 ? 1 : 0, duty, freq: duty > 0 && duty < 1 ? 490 : 0 };
    }
    for (const x of p.wiring.parts) {
      if (x.pins.signal !== m[1]) continue;
      if (x.kind === 'button') bench[x.id] = value ? 0 : 1;
      else if (x.kind === 'temperature') bench[x.id] = Math.round(Math.max(-10, Math.min(60, ((value / 1000) * V - 0.5) * 100)) * 2) / 2;
      else if (m[2] === ':') bench[x.id] = Math.round(Math.max(0, Math.min(100, value / 10)));
    }
  }
  return { pins, bench };
}

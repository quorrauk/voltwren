import type { Board, Part } from './types';

export interface Terminal {
  /** The key in `Part.pins`. */
  key: string;
  label: string;
  needs: 'out' | 'in' | 'analog' | 'i2c' | 'any';
}
export interface Kind {
  kind: string;
  name: string;
  what: string;
  terminals: Terminal[];
  /** Where the power leg goes. "none" means the part only needs its signal and GND. */
  power: 'none' | 'board' | '5V' | 'pick';
  /** Extra bits the wiring needs. */
  extra?: string;
  /** What it does to `value` on the bench: name, lowest, highest, start, unit. */
  input?: { label: string; min: number; max: number; start: number; step: number; unit: string } | 'press';
  /** Milliamps while working. */
  draws: number;
  /** Rough UK price in pounds, checked December 2026 against nothing exact: shown as "about". */
  cost: number;
}

export const KINDS: Kind[] = [
  { kind: 'led', name: 'LED light', what: 'A small light. The long leg goes to the pin.', terminals: [{ key: 'signal', label: 'long leg', needs: 'out' }], power: 'none', extra: '220 Ω resistor', draws: 10, cost: 0.1 },
  { kind: 'button', name: 'Push button', what: 'Joins two wires while you press it.', terminals: [{ key: 'signal', label: 'one side', needs: 'in' }], power: 'none', input: 'press', draws: 0, cost: 0.2 },
  { kind: 'dial', name: 'Dial (potentiometer)', what: 'Gives a value that changes as you turn it.', terminals: [{ key: 'signal', label: 'middle leg', needs: 'analog' }], power: 'board', input: { label: 'Turned', min: 0, max: 100, start: 50, step: 1, unit: '%' }, draws: 1, cost: 0.8 },
  { kind: 'light', name: 'Light sensor', what: 'Gives a higher value in brighter light.', terminals: [{ key: 'signal', label: 'join with resistor', needs: 'analog' }], power: 'board', extra: '10 kΩ resistor', input: { label: 'Brightness', min: 0, max: 100, start: 60, step: 1, unit: '%' }, draws: 1, cost: 0.3 },
  { kind: 'temperature', name: 'Temperature sensor (TMP36)', what: 'Gives a voltage that rises with the temperature.', terminals: [{ key: 'signal', label: 'middle leg', needs: 'analog' }], power: 'board', input: { label: 'Temperature', min: -10, max: 60, start: 21, step: 0.5, unit: '°C' }, draws: 1, cost: 1.5 },
  { kind: 'distance', name: 'Distance sensor (HC-SR04)', what: 'Sends a click too high to hear and times the echo.', terminals: [{ key: 'trig', label: 'Trig', needs: 'out' }, { key: 'echo', label: 'Echo', needs: 'in' }], power: 'pick', input: { label: 'Distance', min: 2, max: 400, start: 30, step: 1, unit: 'cm' }, draws: 15, cost: 2 },
  { kind: 'buzzer', name: 'Buzzer (passive)', what: 'Makes the note you ask for.', terminals: [{ key: 'signal', label: '+ leg', needs: 'out' }], power: 'none', draws: 20, cost: 0.5 },
  { kind: 'servo', name: 'Small servo (SG90)', what: 'A motor that turns to an exact angle.', terminals: [{ key: 'signal', label: 'orange wire', needs: 'out' }], power: '5V', draws: 150, cost: 2.5 },
  { kind: 'display', name: 'Text display (16 × 2, I2C)', what: 'Shows two lines of 16 letters.', terminals: [{ key: 'sda', label: 'SDA', needs: 'i2c' }, { key: 'scl', label: 'SCL', needs: 'i2c' }], power: 'pick', draws: 25, cost: 4 },
  { kind: 'other', name: 'Something else', what: 'Any other part. Voltwren checks its pin and voltage but can\'t simulate it.', terminals: [{ key: 'signal', label: 'signal', needs: 'any' }], power: 'pick', draws: 20, cost: 0 },
];
export const kindOf = (kind: string): Kind => KINDS.find((k) => k.kind === kind) ?? KINDS.at(-1)!;

export const LED_COLOURS: Record<string, string> = { red: '#e23b2e', orange: '#f07f13', yellow: '#e3b505', green: '#2e9e4f', blue: '#2f78d6', white: '#cfd8dc' };

/** The voltage a part runs from. The same voltage comes back on its signal wire. */
export function partVolts(p: Part, board: Board): number {
  const k = kindOf(p.kind);
  if (k.power === '5V') return 5;
  if (k.power === 'pick') return p.options?.power === '3.3' ? 3.3 : p.options?.power === '12' ? 12 : 5;
  return board === 'uno' ? 5 : 3.3;
}
/** The board pin that powers a part, or null. */
export function powerPin(p: Part, board: Board): string | null {
  const k = kindOf(p.kind);
  if (k.power === 'none') return null;
  const v = partVolts(p, board);
  return v === 12 ? null : v === 5 ? '5V' : '3V3';
}

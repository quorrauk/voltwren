/** What the outside world does to the board. Pins are the simulators' numbers. */
export interface Inputs {
  /** Digital pins something drives: number to 0 or 1. */
  levels: Record<number, 0 | 1>;
  /** Analogue pins: number to volts. */
  volts: Record<number, number>;
  sonar: { trig: number; echo: number; mm: number }[];
  display: boolean;
  oled: boolean;
  /** Degrees of tilt, and degrees a second of turning. */
  motion: Tilt | null;
  /** Colour strips: the pin, and how many lights. */
  strips: { pin: number; lights: number }[];
}
export interface Tilt { forward: number; side: number; turn: number }
/** What the screens and strips show. A picture that hasn't changed is the same object as before. */
export interface Shown {
  display: [string, string] | null;
  /** One byte for each dot, 128 across and 64 down. */
  oled: Uint8Array | null;
  /** For each pin: red, green, blue, red, green, blue… */
  strips: Record<number, Uint8Array>;
}
export const DARK: Shown = { display: null, oled: null, strips: {} };
/** What the program does to one pin. `duty` is the share of the time it is on. */
export interface PinState {
  level: 0 | 1;
  /** Pulses a second, or 0 when steady. */
  freq: number;
  duty: number;
}
export type Pins = Record<number, PinState>;
export const NO_INPUTS: Inputs = { levels: {}, volts: {}, sonar: [], display: false, oled: false, motion: null, strips: [] };
export const DISPLAY_ADDRESS = 0x27, OLED_ADDRESS = 0x3c, MOTION_ADDRESS = 0x68;

/** One moment of a finished test run. */
export interface Sample {
  ms: number;
  pins: Pins;
  display: [string, string];
  oled: Uint8Array | null;
  strips: Record<number, Uint8Array>;
}
export interface Run {
  samples: Sample[];
  serial: string;
  /** The program's own error, if it stopped with one. */
  error: string | null;
}
export interface Step {
  ms: number;
  inputs: Inputs;
}

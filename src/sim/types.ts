/** What the outside world does to the board. Pins are the simulators' numbers. */
export interface Inputs {
  /** Digital pins something drives: number to 0 or 1. */
  levels: Record<number, 0 | 1>;
  /** Analogue pins: number to volts. */
  volts: Record<number, number>;
  sonar: { trig: number; echo: number; mm: number }[];
  display: boolean;
}
/** What the program does to one pin. `duty` is the share of the time it is on. */
export interface PinState {
  level: 0 | 1;
  /** Pulses a second, or 0 when steady. */
  freq: number;
  duty: number;
}
export type Pins = Record<number, PinState>;
export const NO_INPUTS: Inputs = { levels: {}, volts: {}, sonar: [], display: false };
export const DISPLAY_ADDRESS = 0x27;

/** One moment of a finished test run. */
export interface Sample {
  ms: number;
  pins: Pins;
  display: [string, string];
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

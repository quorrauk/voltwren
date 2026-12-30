import type { Board } from './types';

export interface PinInfo {
  /** The name printed on the board, and the name used in the pin list. */
  id: string;
  /** The number the simulators use. */
  n: number;
  digital: boolean;
  output: boolean;
  analog: boolean;
  /** A reason to pick another pin first. */
  care?: string;
}

export interface BoardInfo {
  name: string;
  volts: number;
  adcMax: number;
  /** Milliamps the board itself uses. */
  draws: number;
  pins: PinInfo[];
  /** Pin rows as they are printed on the board, top to bottom. */
  left: string[];
  right: string[];
  i2c: { sda: string; scl: string };
}

const uno: PinInfo[] = [
  ...Array.from({ length: 14 }, (_, n): PinInfo => ({
    id: String(n), n, digital: true, output: true, analog: false,
    care: n < 2 ? 'Pins 0 and 1 carry uploads and serial messages. Anything wired here can stop uploads.' : undefined,
  })),
  ...Array.from({ length: 6 }, (_, i): PinInfo => ({ id: `A${i}`, n: 14 + i, digital: true, output: true, analog: true })),
];

const esp = (n: number, o: Partial<PinInfo> = {}): PinInfo => ({ id: String(n), n, digital: true, output: true, analog: false, ...o });
const wifi = 'This pin can\'t read analogue sensors while Wi-Fi is on. Pins 32 to 39 can.';
const esp32: PinInfo[] = [
  esp(0, { care: 'Pin 0 is the BOOT button. If it is held low at power-on, your program won\'t start.' }),
  esp(1, { care: 'Pin 1 carries serial messages to the computer.' }),
  esp(2, { analog: true, care: 'Pin 2 is the blue light on most boards. Uploads can fail if something holds it high.' }),
  esp(3, { care: 'Pin 3 carries serial messages from the computer.' }),
  esp(4, { analog: true, care: undefined }),
  esp(5), 
  esp(12, { analog: true, care: 'If pin 12 is held high at power-on, the board won\'t start.' }),
  esp(13, { analog: true }), esp(14, { analog: true }),
  esp(15, { analog: true }), esp(16), esp(17), esp(18), esp(19), esp(21), esp(22), esp(23),
  esp(25, { analog: true }), esp(26, { analog: true }), esp(27, { analog: true }),
  esp(32, { analog: true }), esp(33, { analog: true }),
  ...[34, 35, 36, 39].map((n) => esp(n, { analog: true, output: false })),
];
/** ESP32 pins whose analogue reading stops working while Wi-Fi is on. */
export const wifiClash = (n: number) => (n < 32 ? wifi : undefined);

export const BOARDS: Record<Board, BoardInfo> = {
  uno: {
    name: 'Arduino Uno', volts: 5, adcMax: 1023, draws: 50, pins: uno,
    left: ['3V3', '5V', 'GND', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
    right: ['GND', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0'],
    i2c: { sda: 'A4', scl: 'A5' },
  },
  esp32: {
    name: 'ESP32 dev board', volts: 3.3, adcMax: 4095, draws: 80, pins: esp32,
    left: ['3V3', '36', '39', '34', '35', '32', '33', '25', '26', '27', '14', '12', '13', 'GND', '5V'],
    right: ['GND', '23', '22', '1', '3', '21', '19', '18', '5', '17', '16', '4', '0', '2', '15'],
    i2c: { sda: '21', scl: '22' },
  },
};

/** Uno pins that can fade a light with analogWrite. */
export const UNO_PWM = ['3', '5', '6', '9', '10', '11'];
export const pinInfo = (b: Board, id: string) => BOARDS[b].pins.find((p) => p.id === id);
export const pinNumber = (b: Board, id: string) => pinInfo(b, id)?.n ?? -1;
export const pinName = (b: Board, n: number) => BOARDS[b].pins.find((p) => p.n === n)?.id ?? String(n);

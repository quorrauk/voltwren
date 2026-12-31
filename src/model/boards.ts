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
  /** Fits on the drawing. */
  short: string;
  /** A line for the New project screen. */
  about: string;
  /** 'uno' programs run on the Uno simulator, the rest on the ESP32 one. */
  family: 'uno' | 'esp32';
  /** What the simulator can't copy about this board, when it stands in for it. */
  standsIn?: string;
  python: boolean;
  volts: number;
  adcMax: number;
  /** Milliamps the board itself uses. */
  draws: number;
  pins: PinInfo[];
  /** Pin rows as they are printed on the board, top to bottom. */
  left: string[];
  right: string[];
  i2c: { sda: string; scl: string };
  /** The light on the board. `low` means it is on when the pin is LOW. */
  led: { n: number; low?: boolean };
  /** The pins analogWrite can fade, when not all of them can. */
  pwm?: string[];
  /** Other names the code may use for a pin. */
  names: Record<string, string>;
  /** Rough UK price in pounds. */
  cost: number;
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

const xiao: PinInfo[] = [1, 2, 3, 4, 5, 6, 43, 44, 7, 8, 9].map((n, i): PinInfo => ({
  id: `D${i}`, n, digital: true, output: true, analog: i !== 6 && i !== 7,
}));
const c3Boot = 'The board looks at this pin while it starts. A part that holds it low can stop your program from starting.';
const c3: PinInfo[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 21].map((n): PinInfo => ({
  id: String(n), n, digital: true, output: true, analog: n < 5,
  care: n === 2 || n === 9 ? `Pin ${n}: ${c3Boot}` : n === 8 ? `Pin 8 is also the board's blue light. ${c3Boot}` : undefined,
}));

/** Uno pins that can fade a light with analogWrite. */
const UNO_PWM = ['3', '5', '6', '9', '10', '11'];
const unoShape = {
  family: 'uno' as const, python: false, volts: 5, adcMax: 1023, pins: uno,
  left: ['3V3', '5V', 'GND', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
  right: ['GND', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0'],
  i2c: { sda: 'A4', scl: 'A5' }, led: { n: 13 }, pwm: UNO_PWM, names: { SDA: 'A4', SCL: 'A5' },
};

export const BOARDS: Record<Board, BoardInfo> = {
  uno: { ...unoShape, name: 'Arduino Uno', short: 'Uno', about: 'the classic one, also called R3', draws: 50, cost: 20 },
  unor4: {
    ...unoShape, name: 'Arduino Uno R4 WiFi', short: 'Uno R4', about: 'or a copy, such as the Freenove Control Board V5 WiFi', draws: 100, cost: 25,
    standsIn: 'The simulator runs this program as an older Uno. It has no Wi-Fi and no light grid, so code that uses those won\'t run here. It can still go on your board: press Upload.',
  },
  esp32: {
    name: 'ESP32 dev board', short: 'ESP32', about: 'the original ESP32, has Wi-Fi', family: 'esp32', python: true, volts: 3.3, adcMax: 4095, draws: 80, cost: 7, pins: esp32,
    left: ['3V3', '36', '39', '34', '35', '32', '33', '25', '26', '27', '14', '12', '13', 'GND', '5V'],
    right: ['GND', '23', '22', '1', '3', '21', '19', '18', '5', '17', '16', '4', '0', '2', '15'],
    i2c: { sda: '21', scl: '22' }, led: { n: 2 }, names: { SDA: '21', SCL: '22', A0: '36', A3: '39', A4: '32', A5: '33', A6: '34', A7: '35' },
  },
  xiao: {
    name: 'XIAO ESP32-S3', short: 'XIAO', about: 'the thumb-sized Seeed Studio board, has Wi-Fi', family: 'esp32', python: false, volts: 3.3, adcMax: 4095, draws: 80, cost: 8, pins: xiao,
    left: ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'], right: ['5V', 'GND', '3V3', 'D10', 'D9', 'D8', 'D7'],
    i2c: { sda: 'D4', scl: 'D5' }, led: { n: 21, low: true },
    names: { SDA: 'D4', SCL: 'D5', ...Object.fromEntries([0, 1, 2, 3, 4, 5, 8, 9, 10].map((i) => [`A${i}`, `D${i}`])) },
    standsIn: 'The simulator runs this program on an original ESP32, with your pins moved to match. It has no camera, microphone or Wi-Fi, so code that needs those won\'t work here.',
  },
  c3: {
    name: 'ESP32-C3 Super Mini', short: 'ESP32-C3', about: 'the very small one, has Wi-Fi', family: 'esp32', python: false, volts: 3.3, adcMax: 4095, draws: 60, cost: 4, pins: c3,
    left: ['5', '6', '7', '8', '9', '10', '20', '21'], right: ['5V', 'GND', '3V3', '4', '3', '2', '1', '0'],
    i2c: { sda: '8', scl: '9' }, led: { n: 8, low: true }, names: { SDA: '8', SCL: '9', ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`A${i}`, String(i)])) },
    standsIn: 'The simulator runs this program on an original ESP32, with your pins moved to match. It has no Wi-Fi.',
  },
};
export const BOARD_LIST = Object.keys(BOARDS) as Board[];

export const pinInfo = (b: Board, id: string) => BOARDS[b].pins.find((p) => p.id === id);
export const pinNumber = (b: Board, id: string) => pinInfo(b, id)?.n ?? -1;
export const pinName = (b: Board, n: number) => BOARDS[b].pins.find((p) => p.n === n)?.id ?? String(n);
/** True when the same wiring and code fit both boards. */
export const samePins = (a: Board, b: Board) => BOARDS[a].pins === BOARDS[b].pins;

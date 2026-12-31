// Parts that talk over I2C, and colour strips. All three simulators share these.
import { Lcd } from './lcd';
import { DISPLAY_ADDRESS, MOTION_ADDRESS, OLED_ADDRESS, type Inputs, type Shown, type Tilt } from './types';

/** A 128 x 64 screen with an SSD1306 chip. */
export class Oled {
  private ram = new Uint8Array(1024);
  private on = false;
  private inverse = false;
  private allOn = false;
  private flipX = false;
  private flipY = false;
  private mode = 2;
  private col = 0;
  private page = 0;
  private cols: [number, number] = [0, 127];
  private pages: [number, number] = [0, 7];
  private pending: number[] = [];
  private want = 0;
  private control = -1;
  private once = false;
  private picture: Uint8Array | null = null;
  private changed = false;

  /** A new message: the first byte says whether orders or dots follow. */
  start() {
    this.control = -1;
  }
  write(b: number) {
    if (this.control < 0) {
      this.control = b & 0x40;
      this.once = (b & 0x80) !== 0;
      return;
    }
    if (this.control) this.dots(b);
    else this.order(b);
    if (this.once) this.control = -1;
  }

  private dots(b: number) {
    this.ram[this.page * 128 + this.col] = b;
    this.changed = true;
    if (this.mode === 2) this.col = (this.col + 1) & 127;
    else if (this.mode === 1) {
      if (this.page++ < this.pages[1]) return;
      this.page = this.pages[0];
      this.col = this.col >= this.cols[1] ? this.cols[0] : this.col + 1;
    } else {
      if (this.col++ < this.cols[1]) return;
      this.col = this.cols[0];
      this.page = this.page >= this.pages[1] ? this.pages[0] : this.page + 1;
    }
    this.page &= 7;
    this.col &= 127;
  }

  private order(b: number) {
    if (this.want) {
      this.pending.push(b);
      if (--this.want) return;
      const [c, x = 0, y = 0] = this.pending;
      if (c === 0x20) this.mode = x & 3;
      else if (c === 0x21) this.cols = [(this.col = x & 127), y & 127];
      else if (c === 0x22) this.pages = [(this.page = x & 7), y & 7];
      return;
    }
    const more = b === 0x21 || b === 0x22 || b === 0xa3 ? 2 : b === 0x26 || b === 0x27 ? 6 : b === 0x29 || b === 0x2a ? 5 : [0x20, 0x81, 0x8d, 0xa8, 0xad, 0xd3, 0xd5, 0xd9, 0xda, 0xdb].includes(b) ? 1 : 0;
    if (more) {
      this.pending = [b];
      this.want = more;
      return;
    }
    if (b < 0x10) this.col = (this.col & 0x70) | b;
    else if (b < 0x18) this.col = (this.col & 15) | ((b & 7) << 4);
    else if (b >= 0xb0 && b < 0xb8) this.page = b & 7;
    else if (b === 0xae || b === 0xaf) this.on = b === 0xaf;
    else if (b === 0xa6 || b === 0xa7) this.inverse = b === 0xa7;
    else if (b === 0xa4 || b === 0xa5) this.allOn = b === 0xa5;
    // Most modules are mounted so that these two together show the picture the right way up.
    else if (b === 0xa0 || b === 0xa1) this.flipX = b === 0xa0;
    else if (b === 0xc0 || b === 0xc8) this.flipY = b === 0xc0;
    this.changed = true;
  }

  /** The dots, or null while the screen is off. */
  dotsNow(): Uint8Array | null {
    if (!this.on) return null;
    if (!this.changed && this.picture) return this.picture;
    this.changed = false;
    const out = new Uint8Array(128 * 64);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 128; x++) {
        const bit = (this.ram[(y >> 3) * 128 + x]! >> (y & 7)) & 1;
        out[(this.flipY ? 63 - y : y) * 128 + (this.flipX ? 127 - x : x)] = this.allOn ? 1 : bit ^ (this.inverse ? 1 : 0);
      }
    }
    return (this.picture = out);
  }
}

/** An MPU-6050. `reg` is its memory, as the program reads it. */
export class Motion {
  readonly reg = new Uint8Array(128);
  private at = 0;
  private first = true;
  private tilt: Tilt = { forward: 0, side: 0, turn: 0 };

  constructor() {
    this.reset();
  }
  private reset() {
    this.reg.fill(0);
    this.reg[0x6b] = 0x40; // it wakes up asleep
    this.reg[0x75] = MOTION_ADDRESS;
    this.feel();
  }
  set(t: Tilt) {
    this.tilt = t;
    this.feel();
  }
  /** Works out the readings from the tilt, in the range the program chose. */
  private feel() {
    const rad = Math.PI / 180;
    const f = this.tilt.forward * rad, s = this.tilt.side * rad;
    const g = 16384 >> ((this.reg[0x1c]! >> 3) & 3), dps = 131 / (1 << ((this.reg[0x1b]! >> 3) & 3));
    const all = [-Math.sin(f) * g, Math.sin(s) * Math.cos(f) * g, Math.cos(s) * Math.cos(f) * g, (22 - 36.53) * 340, 0, 0, this.tilt.turn * dps];
    all.forEach((v, i) => {
      const n = Math.max(-32768, Math.min(32767, Math.round(v))) & 0xffff;
      this.reg[0x3b + i * 2] = n >> 8;
      this.reg[0x3c + i * 2] = n & 255;
    });
    this.reg[0x3a] = 1; // new readings are ready
  }
  start() {
    this.first = true;
  }
  write(b: number) {
    if (this.first) {
      this.first = false;
      this.at = b & 127;
      return;
    }
    this.poke(this.at, b);
    this.at = (this.at + 1) & 127;
  }
  poke(reg: number, b: number) {
    if (reg === 0x6b && b & 0x80) return this.reset();
    if (reg === 0x75 || (reg >= 0x3a && reg <= 0x48)) return; // these can only be read
    this.reg[reg] = reg === 0x68 ? 0 : b;
    if (reg === 0x1b || reg === 0x1c) this.feel();
  }
  read() {
    const b = this.reg[this.at]!;
    this.at = (this.at + 1) & 127;
    return b;
  }
}

/** Everything on the two I2C wires. */
export class Wires {
  readonly lcd = new Lcd();
  readonly oled = new Oled();
  readonly motion = new Motion();
  private now: { start?(): void; write(b: number): void; read?(): number } | null = null;

  /** Starts a message. Gives false if nothing has that address. */
  start(address: number, has: Pick<Inputs, 'display' | 'oled' | 'motion'>, writing = true): boolean {
    this.now = address === DISPLAY_ADDRESS && has.display ? this.lcd : address === OLED_ADDRESS && has.oled ? this.oled : address === MOTION_ADDRESS && has.motion ? this.motion : null;
    if (writing) this.now?.start?.();
    return !!this.now;
  }
  write(b: number) {
    this.now?.write(b);
  }
  read() {
    return this.now?.read?.() ?? 255;
  }
}

/** Turns the bytes on a strip's wire (green first) into red, green and blue. Lights that got nothing keep their colour. */
export function colours(bytes: ArrayLike<number>, lights: number, was?: Uint8Array): Uint8Array {
  const out = new Uint8Array(lights * 3);
  if (was) out.set(was.subarray(0, out.length));
  for (let i = 0; i < lights && i * 3 + 2 < bytes.length; i++) {
    out[i * 3] = bytes[i * 3 + 1]!;
    out[i * 3 + 1] = bytes[i * 3]!;
    out[i * 3 + 2] = bytes[i * 3 + 2]!;
  }
  return out;
}
export const show = (w: Wires, strips: Shown['strips']): Shown => ({ display: w.lcd.lines(), oled: w.oled.dotsNow(), strips });

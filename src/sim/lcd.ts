/** Works out what a 16 x 2 text display shows from the bytes sent to its I2C adapter (PCF8574). */
export class Lcd {
  private cells = new Uint8Array(128).fill(32);
  private at = 0;
  private enable = false;
  private high = -1;
  private nibbles = false;

  write(b: number) {
    const en = (b & 4) !== 0;
    if (this.enable && !en) this.latch(b >> 4, (b & 1) !== 0);
    this.enable = en;
  }

  private latch(nibble: number, isData: boolean) {
    if (!this.nibbles) {
      // It wakes up reading whole bytes. The command 0010 switches it to half bytes.
      if (nibble === 2 && !isData) this.nibbles = true;
      return;
    }
    if (this.high < 0) {
      this.high = nibble;
      return;
    }
    const v = (this.high << 4) | nibble;
    this.high = -1;
    if (isData) {
      this.cells[this.at & 127] = v;
      this.at = (this.at + 1) & 127;
    } else if (v === 1) {
      this.cells.fill(32);
      this.at = 0;
    } else if (v === 2) this.at = 0;
    else if (v & 128) this.at = v & 127;
  }

  /** Two lines of 16 letters. */
  lines(): [string, string] {
    const row = (from: number) => Array.from(this.cells.subarray(from, from + 16), (c) => (c === 223 ? '°' : c < 32 || c > 126 ? ' ' : String.fromCharCode(c))).join('');
    return [row(0), row(64)];
  }
}

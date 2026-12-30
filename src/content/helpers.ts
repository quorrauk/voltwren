export const DISPLAY_H = `// TextDisplay.h: writes on a 16 x 2 text display that has an I2C adapter.
// You don't need to change this file. main.ino uses it.
#pragma once
#include <Arduino.h>
#include <Wire.h>

class TextDisplay : public Print {
 public:
  // Most displays answer at address 0x27. Some answer at 0x3F.
  explicit TextDisplay(uint8_t address = 0x27) : address(address) {}

  // Wakes the display. Gives false if nothing answers.
  bool begin() {
    Wire.begin();
    Wire.beginTransmission(address);
    if (Wire.endTransmission() != 0) return false;
    delay(50);
    half(0x30); delay(5);
    half(0x30); delay(1);
    half(0x30);
    half(0x20);
    command(0x28);
    command(0x0C);
    command(0x06);
    clear();
    return true;
  }
  void clear() { command(0x01); delay(2); }
  // Column 0 to 15, row 0 or 1.
  void at(uint8_t column, uint8_t row) { command(0x80 | (row ? 0x40 : 0) | column); }
  size_t write(uint8_t letter) override { both(letter, 1); return 1; }
  using Print::write;

 private:
  uint8_t address;
  void command(uint8_t c) { both(c, 0); }
  void both(uint8_t value, uint8_t mode) { half((value & 0xF0) | mode); half((value << 4) | mode); }
  void half(uint8_t b) {
    Wire.beginTransmission(address);
    Wire.write(b | 0x08);
    Wire.write(b | 0x0C);
    Wire.write(b | 0x08);
    Wire.endTransmission();
    delayMicroseconds(50);
  }
};
`;
export const DISPLAY_PY = `# textdisplay.py: writes on a 16 x 2 text display that has an I2C adapter.
# You don't need to change this file. main.py uses it.
from time import sleep_ms, sleep_us


class TextDisplay:
    # Most displays answer at address 0x27. Some answer at 0x3F.
    def __init__(self, i2c, address=0x27):
        self.i2c = i2c
        self.address = address
        sleep_ms(50)
        for b in (0x30, 0x30, 0x30, 0x20):
            self._half(b)
            sleep_ms(5)
        for c in (0x28, 0x0C, 0x06):
            self._both(c, 0)
        self.clear()

    def clear(self):
        self._both(0x01, 0)
        sleep_ms(2)

    # Column 0 to 15, row 0 or 1.
    def at(self, column, row):
        self._both(0x80 | (0x40 if row else 0) | column, 0)

    def write(self, text):
        for letter in str(text):
            self._both(ord(letter), 1)

    def _both(self, value, mode):
        self._half((value & 0xF0) | mode)
        self._half(((value << 4) & 0xF0) | mode)

    def _half(self, b):
        self.i2c.writeto(self.address, bytes((b | 0x08, b | 0x0C, b | 0x08)))
        sleep_us(50)
`;

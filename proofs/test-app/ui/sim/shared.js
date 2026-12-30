// Memory shared by the screen and the running program. Whole numbers only.
export const PINS = 40;
export const STOP = 0;               // unused slot the program sleeps on
export const LEVEL = 1;              // LEVEL + gpio: what the outside world drives (0 or 1)
export const ANALOG = LEVEL + PINS;  // ANALOG + gpio: 0 to 4095
export const DEVICE = ANALOG + PINS; // DEVICE + address: 1 if a pretend I2C device is there
export const REGS = DEVICE + 128;    // REGS + address * 256 + register: one byte each
export const SIZE = REGS + 128 * 256;

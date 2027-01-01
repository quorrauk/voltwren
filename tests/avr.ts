// Compiles sketches for the tests with avr-gcc, the way PlatformIO does in the app.
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const AVR = '/usr/share/arduino/hardware/arduino/avr';
/** Made by tests/libraries.sh. */
const LIBS = process.env.LIBRARIES ?? '/tmp/voltwren-libraries';
const libs = ['Servo/src', 'Servo/src/avr', 'Adafruit_NeoPixel', 'Adafruit_SSD1306', 'Adafruit-GFX-Library', 'Adafruit_BusIO', 'Adafruit_MPU6050', 'Adafruit_Sensor'].map((d) => `${LIBS}/${d}`);
const out = join(tmpdir(), 'voltwren-avr');
const inc = [`${AVR}/cores/arduino`, `${AVR}/variants/standard`, `${AVR}/libraries/Wire/src`, `${AVR}/libraries/SPI/src`, ...libs].flatMap((d) => ['-I', d]);
const flags = ['-mmcu=atmega328p', '-DF_CPU=16000000L', '-DARDUINO=10808', '-DARDUINO_AVR_UNO', '-DARDUINO_ARCH_AVR', '-Os', '-ffunction-sections', '-fdata-sections', '-flto', ...inc];
const cpp = ['-std=gnu++17', '-fpermissive', '-fno-exceptions', '-fno-threadsafe-statics'];
let core: Promise<string[]> | undefined;

function buildCore() {
  return (core ??= (async () => {
    mkdirSync(out, { recursive: true });
    const dirs = [`${AVR}/cores/arduino`, `${AVR}/libraries/Wire/src`, `${AVR}/libraries/Wire/src/utility`, `${AVR}/libraries/SPI/src`, ...libs];
    const files = dirs.flatMap((d) => readdirSync(d).filter((f) => /\.(c|cpp|S)$/.test(f) && !/^glcdfont/.test(f)).map((f) => join(d, f)));
    return Promise.all(files.map(async (f) => {
      const o = join(out, f.replaceAll('/', '_') + '.o'), mine = `${o}.${randomUUID()}`;
      if (!existsSync(o)) await run(/\.cpp$/.test(f) ? 'avr-g++' : 'avr-gcc', [...flags, ...(/\.cpp$/.test(f) ? cpp : /\.S$/.test(f) ? ['-x', 'assembler-with-cpp'] : []), '-c', f, '-o', mine]).then(() => {
        // Keep the first one made. Swapping it while another test file links against it breaks that link.
        try { linkSync(mine, o); } catch (e) { if ((e as { code?: string }).code !== 'EEXIST') throw e; }
        rmSync(mine);
      });
      return o;
    }));
  })());
}

/** Gives the compiled program, or the compiler's messages. */
export async function compile(name: string, files: Record<string, string>): Promise<{ hex: string } | { errors: string }> {
  const objects = await buildCore();
  const dir = join(out, name);
  mkdirSync(dir, { recursive: true });
  for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
  writeFileSync(join(dir, 'main.cpp'), `#include <Arduino.h>\n#line 1 "src/main.ino"\n${files['main.ino']}`);
  try {
    await run('avr-g++', [...flags, ...cpp, '-Wall', join(dir, 'main.cpp'), ...objects, '-Wl,--gc-sections', '-lm', '-o', join(dir, 'main.elf')]);
  } catch (e) {
    return { errors: (e as { stderr: string }).stderr };
  }
  await run('avr-objcopy', ['-O', 'ihex', '-R', '.eeprom', join(dir, 'main.elf'), join(dir, 'main.hex')]);
  return { hex: readFileSync(join(dir, 'main.hex'), 'utf8') };
}

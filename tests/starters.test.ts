import { describe, expect, it } from 'vitest';
import { boardIn, starterFor, starterProject, STARTERS } from '../src/content/starters';
import { addWireless, boardAddress, isWireless, WIRELESS_H } from '../src/content/wireless';
import { BOARD_LIST } from '../src/model/boards';
import { check } from '../src/model/checks';
import { goodOhms, ledMilliamps, ledVerdict, strains, sumsFor } from '../src/model/sums';
import type { Part } from '../src/model/types';
import { Uno } from '../src/sim/uno';
import { startValue, toInputs } from '../src/sim/world';
import { compile } from './avr';

const led = (options: Record<string, string>): Part => ({ id: 'l', kind: 'led', name: 'Light', pins: { signal: '9' }, options });

describe('sums', () => {
  it('works out an LED the way a person would', () => {
    const s = sumsFor(led({ colour: 'red', ohms: '220' }), 'uno')!;
    expect(s.lines.map((l) => l.answer)).toEqual(['5 V', '2 V', '3 V', '0.014 A, which is 14 mA', '41 mW']);
    expect(s.verdict.level).toBe('ok');
  });
  it('knows each board\'s limits', () => {
    const red = led({ colour: 'red' });
    expect(ledVerdict(red, 'unor4')).toMatchObject({ level: 'care', text: expect.stringMatching(/8 mA. Use 470 Ω/) });
    expect(goodOhms(red, 'uno')).toBe(150);
    expect(ledVerdict(led({ colour: 'red', ohms: '47' }), 'uno').level).toBe('danger');
    expect(ledVerdict(led({ resistor: 'no' }), 'uno').level).toBe('danger');
    expect(ledVerdict(led({ colour: 'blue' }), 'xiao').text).toMatch(/dim/);
    expect(ledMilliamps(led({ colour: 'red', ohms: '1000' }), 'uno')).toBeCloseTo(3);
    for (const b of BOARD_LIST) for (const colour of ['red', 'green', 'blue', 'white', 'yellow', 'orange']) {
      const p = led({ colour });
      expect(['ok', 'care']).toContain(ledVerdict({ ...p, options: { colour, ohms: String(goodOhms(p, b)) } }, b).level);
    }
  });
  it('burns out what a real board would burn out, and only while it is on', () => {
    const bare = led({ resistor: 'no' });
    expect(strains([bare], 'uno', () => 0)).toEqual([]);
    expect(strains([bare], 'uno', () => 0.1)[0]).toMatchObject({ part: 'l', level: 'burnt', text: expect.stringMatching(/burnt out.*150 Ω/) });
    expect(strains([led({ ohms: '100' })], 'uno', () => 1)[0]!.level).toBe('hot');
    expect(strains([led({}), { ...led({}), id: 'm' }, { ...led({}), id: 'n' }, { ...led({}), id: 'o' }], 'uno', () => 1).map((s) => s.text).join()).toMatch(/Pin 9 is giving .* 4 LEDs/);
    expect(strains([led({})], 'uno', () => 1)).toEqual([]);
  });
});

describe('code from my parts', () => {
  it.each(STARTERS.map((s) => [s.id, s] as const))('%s is wired right on every board', (_id, s) => {
    for (const b of BOARD_LIST) {
      const w = check(starterProject(s, b)).filter((x) => x.level !== 'care');
      expect(w, `${b}: ${JSON.stringify(w)}`).toEqual([]);
    }
  });
  it.each(STARTERS.map((s) => [s.id, s] as const))('%s builds and does something', async (_id, s) => {
    const p = starterProject(s, 'uno'), b = await compile(`starter-${s.id}`, p.files);
    if ('errors' in b) throw new Error(b.errors);
    const uno = new Uno(b.hex);
    let said = '';
    uno.onSerial = (x) => (said += String.fromCharCode(x));
    const bench = Object.fromEntries(p.wiring.parts.map((x) => [x.id, startValue(x)]));
    const press = (on: number) => {
      for (const x of p.wiring.parts) if (x.kind === 'button') bench[x.id] = on;
      const i = toInputs(p.wiring.parts, bench, 'uno');
      // Halfway up the analogue pin, for a sensor the simulator doesn't know.
      uno.set({ ...i, volts: { 14: 2.5, ...i.volts } });
    };
    press(0);
    let any = false;
    for (let ms = 0; ms < (s.id === 'dht11' ? 2200 : 800); ms += 50) {
      if (ms === 200) press(1);
      uno.run(50);
      const shown = uno.shown();
      any ||= Object.values(shown.strips).some((c) => c.some(Boolean)) || !!shown.oled?.some(Boolean) || !!shown.display?.join('').trim() || Object.values(uno.pins()).some((q) => q.level || q.freq);
    }
    expect(any || said.trim()).toBeTruthy();
    if (s.id === 'thermistor') expect(said).toMatch(/temperature:2[45]\./);
    if (s.id === 'motion') expect(said).toMatch(/z:1\.00/);
    if (s.id === 'distance') expect(said).toMatch(/cm:(29|30)/);
  }, 60_000);
  it('finds parts by the names in a Sparkbench list', () => {
    const is = Object.entries({
      'Red LED, 5 mm': 'led', 'Clear LED, 5 mm (probably white)': 'led', 'RGB LED, 4 legs, frosted': 'rgb', 'WS2812B colour LED strip, 5 V': 'strip', 'LED matrix panel, bendy, colour, 5 V, 16 × 16': 'strip', 'Micro servo (SG90 size)': 'servo',
      'Motion sensor (PIR, HC-SR501 type)': 'pir', 'MPU-6050 motion sensor (GY-521 type)': 'motion', 'LCD screen, 16 × 2 letters (I2C)': 'display', 'OLED display, 2.42 inch, 128 × 64 (I2C)': 'oled', 'Active buzzer': 'active-buzzer', 'Temperature sensor (thermistor, 10 kΩ)': 'thermistor',
    });
    for (const [name, id] of is) expect(starterFor(name)?.id, name).toBe(id);
    for (const none of ['LED bar graph, 10 segments', 'Relay, 5 V coil', 'Snap red LED (17)', '7-segment display, 1 digit', 'Jumper wires', 'LED matrix, 8 × 8', 'ESP32-C6 Super Mini', 'Stepper driver board (ULN2003 type)']) expect(starterFor(none), none).toBeUndefined();
    expect(boardIn('Freenove Control Board V5 WiFi (Uno R4 WiFi style)')).toBe('unor4');
    expect(boardIn('Seeed Studio XIAO ESP32-S3 Sense')).toBe('xiao');
    expect(boardIn('ESP32-C6 Super Mini')).toBeUndefined();
  });
});

describe('wireless uploads', () => {
  it('go into an ordinary program, once', () => {
    const made = addWireless({ 'main.ino': '// void setup() {\nvoid setup() { pinMode(2, OUTPUT); }\nvoid loop() {\n  delay(1);\n}\n' }, 'my-lamp')!;
    expect(made['main.ino']).toBe('#include "wireless.h"\n// void setup() {\nvoid setup() {\n  startWireless("my-lamp");  // the board\'s name on your Wi-Fi\n  pinMode(2, OUTPUT); }\nvoid loop() {\n  wirelessUpdates();  // looks for new code sent over Wi-Fi\n  delay(1);\n}\n');
    expect(isWireless(made)).toBe(true);
    expect(addWireless(made, 'my-lamp')).toEqual(made);
    expect(addWireless({ 'main.ino': 'int x;' }, 'a')).toBeNull();
    expect(boardAddress('wrist-lamp-2')).toBe('wrist-lamp-2');
    expect(WIRELESS_H).not.toMatch(/password":/);
  });
});

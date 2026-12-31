import { describe, expect, it } from 'vitest';
import { compare, points, read, type Power } from '../src/model/meter';
import type { Part, Project } from '../src/model/types';
import type { Pins } from '../src/sim/types';

const parts: Part[] = [
  { id: 'led', kind: 'led', name: 'Red LED', pins: { signal: '9' }, options: { colour: 'red', ohms: '220' } },
  { id: 'dial', kind: 'dial', name: 'Dial', pins: { signal: 'A0' } },
  { id: 'btn', kind: 'button', name: 'Button', pins: { signal: '2' } },
];
const power = (pins: Pins, bench = {}, code = 'pinMode(2, INPUT_PULLUP);', burnt = false): Power => ({
  project: { slug: 'x', meta: { name: 'x', board: 'uno', lang: 'cpp', libs: [], maybePatent: false, lesson: null }, wiring: { parts }, files: { 'main.ino': code } } as Project, pins, bench, burnt: () => burnt,
});
const on = { 9: { level: 1, freq: 0, duty: 1 } } as Pins;

describe('the multimeter', () => {
  it('splits the volts between the resistor and the LED', () => {
    const w = power(on);
    expect(read('pin:9', 'pin:GND', w).volts).toBe(5);
    expect(read('part:led:0', 'pin:GND', w).volts).toBe(2);
    expect(read('pin:9', 'part:led:0', w).volts).toBe(3);
    expect(read('part:led:0', 'pin:9', w).volts).toBe(-3);
    expect(read('part:led:0', 'pin:9', w).lines.join(' ')).toMatch(/other way round/);
    expect(read('part:led:0', 'part:led:1', power(on, {}, '', true)).volts).toBe(5);
  });
  it('averages a pin that switches quickly, and reads parts', () => {
    expect(read('pin:9', 'pin:GND', power({ 9: { level: 1, freq: 490, duty: 0.5 } })).volts).toBe(2.5);
    expect(read('pin:A0', 'pin:GND', power({}, { dial: 25 })).volts).toBe(1.25);
    expect(read('pin:2', 'pin:GND', power({})).volts).toBe(5);
    expect(read('pin:2', 'pin:GND', power({}, { btn: 1 })).volts).toBe(0);
    expect(read('pin:2', 'pin:GND', power({}, {}, '')).volts).toBeNull();
    expect(read('pin:7', 'pin:GND', power({})).volts).toBeNull();
    expect(read('part:led:0', 'part:led:1', power({})).volts).toBe(0);
    expect(read('pin:5V', 'pin:3V3', power({})).volts).toBeCloseTo(1.7);
  });
  it('gives a reading or a reason at every point', () => {
    for (const x of points(power(on).project)) {
      const r = read(x, 'pin:GND', power(on));
      expect(r.lines.join('').length, x).toBeGreaterThan(10);
      expect(r.volts === null || Number.isFinite(r.volts), x).toBe(true);
    }
  });
  it('helps when a real meter disagrees', () => {
    expect(compare(4.93, 5).ok).toBe(true);
    expect(compare(-4.9, 5).text).toMatch(/Swap/);
    expect(compare(0, 5).text).toMatch(/nothing there/);
    expect(compare(5, 2).text).toMatch(/higher/);
    expect(compare(2, 5).text).toMatch(/lower/);
  });
});

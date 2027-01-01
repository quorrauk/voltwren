// The netlist for KiCad: the right legs join, and names can't break the file.
import { describe, expect, it } from 'vitest';
import { BOARD_LIST } from '../src/model/boards';
import { kicadNetlist, pcbParts } from '../src/model/kicad';
import { KINDS } from '../src/model/parts';
import type { Board, Part, Project } from '../src/model/types';

const part = (kind: Part['kind'], pins: Part['pins'], more: Partial<Part> = {}): Part => ({ id: kind, kind, name: kind, pins, ...more } as Part);
const project = (board: Board, ...parts: Part[]) => ({ meta: { name: 'Night light', board } as Project['meta'], wiring: { parts } });
const nets = (p: ReturnType<typeof project>) => Object.fromEntries([...pcbParts(p).nets].map(([n, legs]) => [n, legs.map(([r, pad]) => `${r}.${pad}`)]));

describe('send to KiCad', () => {
  it('joins an LED through its resistor, with the short leg on GND', () => {
    expect(nets(project('uno', part('led', { signal: '9' }, { options: { ohms: '330' } } as Partial<Part>)))).toEqual({
      PIN_9: ['R1.1', 'A1.24'], D1_LONG_LEG: ['R1.2', 'D1.2'], GND: ['D1.1', 'A1.6', 'A1.7', 'A1.29'],
    });
  });
  it('gives a light sensor its resistor and a dial its middle leg', () => {
    const n = nets(project('uno', part('light', { signal: 'A0' }), part('dial', { signal: 'A1' })));
    expect(n.PIN_A0).toEqual(['R1.2', 'R2.1', 'A1.9']);
    expect(n.PIN_A1).toEqual(['RV1.2', 'A1.10']);
    expect(n['+5V']).toEqual(['R1.1', 'RV1.1', 'A1.5']);
  });
  it('keeps two parts on the same I2C pins on one net', () => {
    const n = nets(project('uno', part('oled', { sda: 'A4', scl: 'A5' }), part('motion', { sda: 'A4', scl: 'A5' })));
    expect(n.PIN_A4).toEqual(['J1.4', 'J2.4', 'A1.13']);
    expect(n.PIN_A5).toEqual(['J1.3', 'J2.3', 'A1.14']);
  });
  it('puts small boards on two rows, and an ESP32 dev board on a row of wires', () => {
    expect(nets(project('c3', part('buzzer', { signal: '4' }))).PIN_4).toEqual(['BZ1.1', 'J2.4']);
    const wires = pcbParts(project('esp32', part('buzzer', { signal: '18' })));
    expect(wires.comps.at(-1)!.value).toMatch(/18, GND$/);
  });
  it('keeps 12 V away from the board', () => {
    expect(nets(project('uno', part('other', { signal: '3' }, { options: { power: '12' } } as Partial<Part>)))['+12V']).toEqual(['J1.1']);
  });
  it('makes a sound file for every kind of part on every board, whatever it is called', () => {
    for (const board of BOARD_LIST) for (const k of KINDS) {
      const pins = Object.fromEntries(k.terminals.map((t, i) => [t.key, ['5', '6'][i]!]));
      const text = kicadNetlist(project(board, part(k.kind, pins, { name: 'my "big\\" (one)\n' })));
      const bare = text.replace(/"[^"\n]*"/g, '');
      expect(bare, `${board} ${k.kind}`).not.toMatch(/["\\]/);
      expect(bare.split('(').length).toBe(bare.split(')').length);
      const refs = [...text.matchAll(/\(comp \(ref "([^"]+)"/g)].map((m) => m[1]);
      expect(new Set(refs).size).toBe(refs.length);
      for (const [, r] of text.matchAll(/\(node \(ref "([^"]+)"/g)) expect(refs).toContain(r);
    }
  });
});

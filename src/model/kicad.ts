// Turns the wiring into a netlist for KiCad: which parts there are, and which legs join. Where things go on the board is the person's own design.
import { BOARDS } from './boards';
import { powerPin } from './parts';
import { ledOhms, ohmsText } from './sums';
import type { Board, Project } from './types';

const header = (n: number) => `Connector_PinHeader_2.54mm:PinHeader_1x${String(n).padStart(2, '0')}_P2.54mm_Vertical`;
const socket = (n: number) => `Connector_PinSocket_2.54mm:PinSocket_1x${String(n).padStart(2, '0')}_P2.54mm_Vertical`;
const RESISTOR = 'Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P10.16mm_Horizontal';
/** The Arduino Uno footprint numbers its holes 1 to 32. */
const UNO: Record<string, string[]> = { '3V3': ['4'], '5V': ['5'], GND: ['6', '7', '29'], VIN: ['8'], ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((n) => [`A${n}`, [String(9 + n)]])), ...Object.fromEntries(Array.from({ length: 14 }, (_, n) => [String(n), [String(15 + n)]])) };
/** The holes of each module, in the order most makers use. The names are in the value, so they are easy to compare with a real one. */
const MODULES: Record<string, string[]> = {
  distance: ['+', 'trig', 'echo', '-'], servo: ['-', '+', 'signal'], strip: ['+', 'signal', '-'], display: ['-', '+', 'sda', 'scl'], oled: ['-', '+', 'scl', 'sda'],
  motion: ['+', '-', 'scl', 'sda', '', '', '', ''], other: ['+', '-', 'signal'],
};
const SAYS: Record<string, string> = { '+': 'V+', '-': 'GND', '': 'unused', trig: 'Trig', echo: 'Echo', sda: 'SDA', scl: 'SCL', signal: 'signal' };

interface Comp { ref: string; value: string; footprint: string; symbol: [string, string] }
/** Every part that goes on the PCB, and every net that joins them. */
export function pcbParts(p: Pick<Project, 'wiring' | 'meta'>): { comps: Comp[]; nets: Map<string, [string, string][]> } {
  const board: Board = p.meta.board, b = BOARDS[board], comps: Comp[] = [], nets = new Map<string, [string, string][]>(), count: Record<string, number> = {};
  const add = (letter: string, value: string, footprint: string, lib: string, part: string) => {
    const ref = letter + (count[letter] = (count[letter] ?? 0) + 1);
    comps.push({ ref, value, footprint, symbol: [lib, part] });
    return ref;
  };
  const join = (net: string, ref: string, pad: string) => nets.set(net, [...(nets.get(net) ?? []), [ref, pad]]);
  const net = (pin: string) => (pin === 'GND' ? 'GND' : pin === '5V' ? '+5V' : pin === '3V3' ? '+3V3' : `PIN_${pin}`);
  const wanted = new Set<string>();
  const wire = (pin: string | null | undefined, ref: string, pad: string) => { if (!pin) return; wanted.add(pin); join(net(pin), ref, pad); };

  for (const x of p.wiring.parts) {
    const s = x.pins.signal, plus = powerPin(x, board);
    const named = (v: string) => `${x.name} (${v})`;
    if (x.kind === 'led') {
      const d = add('D', named('LED'), 'LED_THT:LED_D5.0mm', 'Device', 'LED'), ohms = ledOhms(x);
      // Pad 1 is the short leg.
      wire('GND', d, '1');
      if (!ohms) wire(s, d, '2');
      else if (s) { const r = add('R', ohmsText(ohms), RESISTOR, 'Device', 'R'); wire(s, r, '1'); join(`${d}_LONG_LEG`, r, '2'); join(`${d}_LONG_LEG`, d, '2'); }
    } else if (x.kind === 'button') {
      const r = add('SW', named('button'), 'Button_Switch_THT:SW_PUSH_6mm', 'Switch', 'SW_Push');
      wire(s, r, '1'); wire('GND', r, '2');
    } else if (x.kind === 'dial') {
      const r = add('RV', named('10k'), 'Potentiometer_THT:Potentiometer_Bourns_3386P_Vertical', 'Device', 'R_Potentiometer');
      wire(plus, r, '1'); wire(s, r, '2'); wire('GND', r, '3');
    } else if (x.kind === 'light') {
      const l = add('R', named('light sensor'), 'OptoDevice:R_LDR_5.1x4.3mm_P3.4mm_Vertical', 'Device', 'R_Photo'), r = add('R', '10 kΩ', RESISTOR, 'Device', 'R');
      wire(plus, l, '1'); wire(s, l, '2'); wire(s, r, '1'); wire('GND', r, '2');
    } else if (x.kind === 'temperature') {
      const r = add('U', named('TMP36'), 'Package_TO_SOT_THT:TO-92_Inline', 'Sensor_Temperature', 'TMP36');
      wire(plus, r, '1'); wire(s, r, '2'); wire('GND', r, '3');
    } else if (x.kind === 'buzzer') {
      const r = add('BZ', named('buzzer'), 'Buzzer_Beeper:Buzzer_12x9.5RM7.6', 'Device', 'Buzzer');
      wire(s, r, '1'); wire('GND', r, '2');
    } else {
      const legs = MODULES[x.kind] ?? MODULES.other!;
      const r = add('J', named(legs.map((l) => SAYS[l]).join(', ')), header(legs.length), 'Connector_Generic', `Conn_01x${String(legs.length).padStart(2, '0')}`);
      legs.forEach((l, i) => {
        if (l === '-') wire('GND', r, String(i + 1));
        else if (l === '+') { if (plus) wire(plus, r, String(i + 1)); else if (x.options?.power === '12') join('+12V', r, String(i + 1)); }
        else if (l) wire(x.pins[l], r, String(i + 1));
      });
    }
  }
  if (b.family === 'uno') {
    const a = add('A', `${b.name} (plugs in underneath)`, 'Module:Arduino_UNO_R3', 'MCU_Module', 'Arduino_UNO_R3');
    for (const pin of wanted) for (const pad of UNO[pin] ?? []) join(net(pin), a, pad);
  } else if (board === 'esp32') {
    // Makers put the pins of this board in different places, so it gets a row of holes for wires, one for each pin in use.
    const pins = [...wanted];
    if (pins.length) { const j = add('J', `Wires to the ${b.name}: ${pins.join(', ')}`, header(pins.length), 'Connector_Generic', `Conn_01x${String(pins.length).padStart(2, '0')}`); pins.forEach((pin, i) => join(net(pin), j, String(i + 1))); }
  } else {
    for (const side of ['left', 'right'] as const) {
      const pins = b[side], n = String(pins.length).padStart(2, '0');
      const j = add('J', `${b.name}, ${side} side`, socket(pins.length), 'Connector_Generic', `Conn_01x${n}`);
      pins.forEach((pin, i) => { if (wanted.has(pin)) join(net(pin), j, String(i + 1)); });
    }
  }
  return { comps, nets };
}

/** Text that is safe between quotes in KiCad's file. */
const quote = (s: string) => `"${s.replace(/[\\"]/g, "'").replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 200)}"`;
export function kicadNetlist(p: Pick<Project, 'wiring' | 'meta'>, date = new Date()): string {
  const { comps, nets } = pcbParts(p);
  const parts = comps.map((c) => `    (comp (ref ${quote(c.ref)}) (value ${quote(c.value)}) (footprint ${quote(c.footprint)}) (libsource (lib ${quote(c.symbol[0])}) (part ${quote(c.symbol[1])}) (description "From Voltwren")))`);
  const joins = [...nets].map(([name, legs], i) => `    (net (code "${i + 1}") (name ${quote(name)})\n${legs.map(([ref, pad]) => `      (node (ref ${quote(ref)}) (pin ${quote(pad)}))`).join('\n')})`);
  return `(export (version "E")\n  (design\n    (source ${quote(p.meta.name)})\n    (date "${date.toISOString().slice(0, 10)}")\n    (tool "Voltwren"))\n  (components\n${parts.join('\n')})\n  (nets\n${joins.join('\n')}))\n`;
}

// Ready-made circuits to open, run and change. Each one is checked by running it in the tests.
import type { Circuit, Item } from '../model/circuit';
import type { Hands } from '../sim/circuit';

export interface Sample {
  id: string; title: string; about: string; tries: string[]; snap: boolean;
  /** The experiments in Make: Electronics, third edition, that use the same idea. */
  book?: string;
  red?: [number, number]; black?: [number, number];
  hands?: Hands;
  items: () => Item[];
}
type Bit = Omit<Item, 'id'>;
const p = (kind: string, x: number, y: number, turn = 0, value?: number, more: Partial<Item> = {}): Bit => ({ kind, x, y, turn, ...(value === undefined ? {} : { value }), ...more });
/** A wire between two dots in a straight line. */
const w = (x1: number, y1: number, x2: number, y2: number): Bit => ({ kind: 'wire', x: Math.min(x1, x2), y: Math.min(y1, y2), turn: y1 === y2 ? 0 : 1, len: Math.abs(x1 - x2) + Math.abs(y1 - y2) });
const all = (...bits: Bit[]) => () => bits.map((b, n): Item => ({ id: `s${n + 1}`, ...b }));
/** The wires to a battery that stands at the left, between the top and bottom lines. */
const supply = (x: number, top: number, bottom: number, right: number, volts = 9): Bit[] => [p('battery', x, top + 3, 1, volts), w(x, top, x, top + 3), w(x, top + 5, x, bottom), w(x, bottom, right, bottom)];
/** A 555 in the middle, with power, ground and reset joined. */
const chip = (right: number): Bit[] => [p('555', 9, 4), ...supply(1, 1, 12, right), w(1, 1, right, 1), w(12, 1, 12, 4), w(7, 4, 9, 4), w(7, 4, 7, 12)];
const repeats = (c: number): Bit[] => [
  ...chip(16), w(9, 7, 9, 11), w(9, 11, 16, 11), w(16, 1, 16, 11),
  p('resistor', 14, 1, 1, 1e4), w(14, 3, 14, 5), w(12, 5, 14, 5), p('resistor', 14, 5, 1, 47e3), w(14, 7, 14, 8), p('cap', 14, 8, 1, c), w(14, 10, 14, 12),
  w(12, 6, 13, 6), w(13, 6, 13, 8), w(13, 8, 14, 8), w(13, 3, 13, 6), w(6, 3, 13, 3), w(6, 3, 6, 5), w(6, 5, 9, 5), w(8, 6, 9, 6),
];
const load: Bit[] = [p('resistor', 12, 1, 1, 470), p('led', 12, 3, 1), p('npn', 10, 5), w(12, 7, 12, 9), w(8, 6, 10, 6)];
const snapFrame: Bit[] = [w(3, 1, 3, 7), w(9, 3, 9, 7), w(3, 7, 5, 7), p('snap-b1', 5, 7), w(7, 7, 9, 7), p('snap-r1', 3, 1), p('snap-d1', 5, 1, 1), p('snap-q2', 5, 3), w(7, 3, 9, 3)];

export const SAMPLES: Sample[] = [
  {
    id: 'light', title: 'Light an LED', book: 'Experiments 2 and 3', snap: false, about: 'A battery, a switch, a resistor and a light. Everything else is built from this.',
    tries: ['Click the switch to turn it on.', 'Click the resistor and read the current. Guess what 1.5 kΩ will do, then change it.', 'Turn the LED round with Turn, and see what happens.', 'Set the resistor to 10 Ω to burn the LED out. It costs nothing here.'],
    items: all(...supply(2, 1, 8, 12), w(2, 1, 6, 1), p('switch', 6, 1), w(8, 1, 10, 1), p('resistor', 10, 1, 0, 470), p('led', 12, 1, 1), w(12, 3, 12, 8)),
  },
  {
    id: 'share', title: 'Share the voltage', book: 'Experiment 3', snap: false, about: 'Two resistors in a row share the 9 V. The bigger one takes the bigger share.', red: [10, 4], black: [10, 7],
    tries: ['Read the meter. It shows the voltage across the bottom resistor.', 'Work it out: 9 × 2200 ÷ (1000 + 2200).', 'Make both resistors the same, and guess the answer first.'],
    items: all(...supply(4, 1, 8, 10), w(4, 1, 10, 1), p('resistor', 10, 1, 1, 1e3), w(10, 3, 10, 5), p('resistor', 10, 5, 1, 2200), w(10, 7, 10, 8)),
  },
  {
    id: 'stairs', title: 'Two switches, one light', book: 'Experiment 6', snap: false, about: 'The switches at the top and bottom of the stairs. Either one changes the light.',
    tries: ['Click each switch in turn. Does it matter which one you press?', 'Follow the moving dots to see which wire the current takes.'],
    items: all(p('battery', 2, 4, 1, 9), w(2, 4, 5, 4), p('changeover', 5, 3), w(7, 3, 10, 3), w(7, 5, 10, 5), p('changeover', 12, 5, 2), w(12, 4, 14, 4), p('resistor', 14, 4, 0, 470), p('led', 16, 4, 1), w(16, 6, 16, 8), w(2, 6, 2, 8), w(2, 8, 16, 8)),
  },
  {
    id: 'relay', title: 'A relay changes lights', book: 'Experiment 7', snap: false, about: 'The button sends current through a coil. The coil pulls a switch over, in another circuit.',
    tries: ['Hold the button. The light should change from red to green.', 'Click the relay to see the current in its coil.'],
    items: all(...supply(2, 1, 10, 15), w(2, 1, 9, 1), p('button', 5, 1, 1), w(5, 3, 5, 4), w(5, 4, 7, 4), p('relay', 7, 4), w(7, 6, 7, 10), w(9, 1, 9, 5), w(11, 4, 13, 4), p('resistor', 13, 4, 0, 470), p('led', 15, 4, 1), w(15, 6, 15, 10), w(11, 6, 11, 8), p('resistor', 11, 8, 0, 470), p('led', 13, 8, 1, undefined, { colour: 'green' })),
  },
  {
    id: 'clicker', title: 'A relay that switches itself', book: 'Experiment 8', snap: false, about: 'The coil gets its power through its own switch. When it pulls, it cuts itself off. The capacitor slows it down enough to see.',
    tries: ['Turn on the switch and watch the light.', 'Make the capacitor 470 µF. Faster or slower?', 'Delete the capacitor. It becomes a buzzer, so slow time down to see it.'],
    items: all(...supply(2, 1, 10, 13), w(2, 1, 3, 1), p('switch', 3, 1), w(5, 1, 9, 1), w(9, 1, 9, 5), p('relay', 7, 4), w(11, 2, 11, 4), w(7, 2, 11, 2), w(7, 2, 7, 4), w(5, 4, 7, 4), p('cap', 5, 4, 1, 1e-3), w(5, 6, 7, 6), w(7, 6, 7, 10), w(11, 6, 11, 8), p('resistor', 11, 8, 0, 470), p('led', 13, 8, 1)),
  },
  {
    id: 'fill', title: 'Fill a capacitor', book: 'Experiment 9', snap: false, about: 'A capacitor fills through a resistor, quickly at first and then slower. Then you empty it through a light.', red: [10, 4], black: [10, 6],
    tries: ['Hold the left button and watch the graph climb.', 'It gets to about 63% after resistance × capacitance: 1000 × 0.001 is 1 second.', 'Let go, then hold the right button. The light fades as it empties.'],
    items: all(...supply(2, 2, 9, 16), w(2, 2, 4, 2), p('button', 4, 2), p('resistor', 6, 2, 0, 1e3), w(8, 2, 12, 2), w(10, 2, 10, 4), p('cap', 10, 4, 1, 1e-3), w(10, 6, 10, 9), p('button', 12, 2), p('resistor', 14, 2, 0, 470), p('led', 16, 2, 1), w(16, 4, 16, 9)),
  },
  {
    id: 'transistor', title: 'A transistor as a switch', book: 'Experiment 10', snap: false, about: 'A tiny current through the button lets a much bigger one through the light.',
    tries: ['Hold the button, and click the transistor. Compare the current at its base with the one at its collector.', 'Change the 33 kΩ resistor to 1 MΩ. The light dims, because the base gets too little.'],
    items: all(...supply(2, 1, 9, 12), w(2, 1, 12, 1), ...load, p('button', 4, 1, 1), w(4, 3, 4, 6), w(4, 6, 6, 6), p('resistor', 6, 6, 0, 33e3)),
  },
  {
    id: 'night', title: 'A light that comes on in the dark', book: 'Experiment 10', snap: false, about: 'In bright light, the sensor pulls the base down and keeps the transistor off. In the dark, it lets go.', hands: { s12: 0.9 },
    tries: ['Move the brightness slider down slowly. Where does it come on?', 'Make the 47 kΩ resistor smaller. It needs more light before it goes off.'],
    items: all(...supply(2, 1, 9, 12), w(2, 1, 12, 1), ...load, p('resistor', 8, 1, 1, 47e3), p('ldr', 8, 6, 1), w(8, 3, 8, 6), w(8, 8, 8, 9)),
  },
  {
    id: 'flasher', title: 'Two lights that take turns', book: 'Experiments 11 and 14', snap: false, about: 'Each transistor switches the other off, then waits for a capacitor. No chip, no code.', red: [5, 8], black: [7, 12],
    tries: ['Watch the graph. Each time a light changes, the base is pushed below zero, then climbs slowly back.', 'Make both capacitors 1 µF. How much faster is it?', 'Change only one of them, to make one light stay on longer.'],
    items: all(...supply(1, 1, 12, 17), w(1, 1, 17, 1), p('resistor', 7, 1, 1, 470), p('led', 7, 3, 1), w(7, 5, 7, 7), p('npn', 5, 7), w(7, 9, 7, 12), p('resistor', 5, 1, 1, 47e3), w(5, 3, 5, 8),
      p('resistor', 17, 1, 1, 470), p('led', 17, 3, 1, undefined, { colour: 'green' }), w(17, 5, 17, 7), p('npn', 15, 7), w(17, 9, 17, 12), p('resistor', 15, 1, 1, 47e3), w(15, 3, 15, 8),
      w(7, 6, 10, 6), p('cap', 10, 6, 0, 1e-5), w(12, 6, 15, 6), w(17, 6, 19, 6), w(19, 6, 19, 10), w(12, 10, 19, 10), p('cap', 12, 10, 2, 1e-5), w(3, 10, 10, 10), w(3, 8, 3, 10), w(3, 8, 5, 8)),
  },
  {
    id: 'pulse', title: 'One press, one pulse', book: 'Experiment 15', snap: false, about: 'A 555 timer turns a quick press into a light that stays on for an exact time.', red: [13, 9], black: [13, 11],
    tries: ['Press the button quickly. The light stays on for about 1.1 seconds.', 'The time is 1.1 × resistance × capacitance. What makes it 5 seconds?', 'Watch the graph. The chip stops when the capacitor reaches 6 V, two thirds of 9 V.'],
    items: all(...chip(15), w(5, 5, 9, 5), p('resistor', 5, 1, 1, 1e4), w(5, 3, 5, 5), p('button', 5, 5, 1), w(5, 7, 5, 12), w(8, 6, 9, 6), w(8, 6, 8, 8), p('resistor', 8, 8, 1, 470), p('led', 8, 10, 1),
      w(9, 7, 9, 8), w(9, 8, 14, 8), w(14, 1, 14, 8), w(12, 5, 12, 6), w(12, 5, 13, 5), w(13, 1, 13, 2), p('resistor', 13, 2, 1, 1e5), w(13, 4, 13, 9), p('cap', 13, 9, 1, 1e-5), w(13, 11, 13, 12), w(12, 7, 15, 7), p('cap', 15, 7, 1, 1e-8), w(15, 9, 15, 12)),
  },
  {
    id: 'blink555', title: 'A 555 that flashes', book: 'Experiment 16', snap: false, about: 'The chip fills and empties a capacitor by itself, over and over.', red: [14, 8], black: [14, 10],
    tries: ['The graph goes up and down between 3 V and 6 V: one third and two thirds of 9 V.', 'Make the capacitor 1 µF. What changes?', 'Change the 47 kΩ resistor. Does the light stay off for longer, on for longer, or both?'],
    items: all(...repeats(1e-5), p('resistor', 8, 6, 1, 470), p('led', 8, 8, 1), w(8, 10, 8, 12)),
  },
  {
    id: 'tone', title: 'A 555 that makes a note', book: 'Experiments 16 and 17', snap: false, about: 'The same circuit with a capacitor 1000 times smaller. It flashes too fast to see, but you can hear it.',
    tries: ['Tick "Play the sound" to hear it.', 'Make the 47 kΩ resistor bigger. Does the note go up or down?', 'Slow time down 1000 times to see single waves on the graph.'],
    red: [8, 10], black: [8, 12],
    items: all(...repeats(1e-8), p('cap', 8, 6, 1, 1e-5), p('resistor', 8, 8, 1, 100), p('speaker', 8, 10, 1)),
  },
  {
    id: 'fuse', title: 'Blow a fuse', book: 'Experiment 4', snap: false, about: 'The switch makes a short circuit across the bulb. The fuse goes first, and saves everything else.',
    tries: ['The bulb takes half an amp, so a 1 A fuse is happy.', 'Turn on the switch. Then press "Fit a new one" and try a 3 A fuse.'],
    items: all(p('battery', 2, 4, 1, 6), w(2, 2, 2, 4), w(2, 2, 4, 2), p('fuse', 4, 2, 0, 1), w(6, 2, 12, 2), w(9, 2, 9, 4), p('lamp', 9, 4, 1), w(9, 6, 9, 8), w(12, 2, 12, 4), p('switch', 12, 4, 1), w(12, 6, 12, 8), w(2, 6, 2, 8), w(2, 8, 12, 8)),
  },
  {
    id: 'snap-lamp', title: 'Lamp and switch', snap: true, about: 'Two battery holders in a row give 6 V, which is what the lamp wants.',
    tries: ['Click the switch.', 'Swap the lamp for the motor, M1.'],
    items: all(p('snap-b1', 5, 5, 2), p('snap-b1', 3, 5, 2), p('snap-s1', 5, 5, 3), p('snap-l2', 5, 3, 2), w(1, 3, 3, 3), w(1, 3, 1, 5)),
  },
  {
    id: 'snap-led', title: 'Press for a light', snap: true, about: 'An LED with a resistor to keep it safe.',
    tries: ['Hold the press switch.', 'Turn the LED round. Does it still light?', 'Swap R1 for R2. That is ten times the ohms.'],
    items: all(p('snap-b1', 3, 5, 2), p('snap-s2', 3, 5, 3), p('snap-r1', 3, 3, 3), p('snap-d1', 3, 1, 2), w(1, 1, 1, 5)),
  },
  {
    id: 'snap-touch', title: 'Touch to light', snap: true, about: 'Your finger lets almost no current through, but the transistor only needs a little.',
    tries: ['Hold the touch plate.', 'Click the transistor, and compare the currents at its base and collector.'],
    items: all(...snapFrame, p('snap-tp', 3, 5), w(5, 5, 6, 5), w(6, 4, 6, 5)),
  },
  {
    id: 'snap-dark', title: 'Light in the dark', snap: true, about: 'The light sensor holds the transistor off until it gets dark.', hands: { s14: 0.9 },
    tries: ['Move the brightness slider down.', 'Swap the places of R4 and the sensor. Now it lights when it is bright.'],
    items: all(...snapFrame, p('snap-r4', 3, 5), w(5, 5, 6, 5), w(6, 4, 6, 5), w(8, 5, 9, 5), p('snap-pr', 6, 5)),
  },
  {
    id: 'snap-delay', title: 'A light that stays on', snap: true, about: 'The big capacitor keeps the transistor going after you let go.',
    tries: ['Press the switch for a second, then let go and count.', 'Swap C5 for C4. Does it stay on for longer?'],
    items: all(...snapFrame, p('snap-s2', 3, 6), w(5, 6, 6, 6), p('snap-r4', 6, 4, 1), p('snap-c5', 6, 6), w(8, 6, 9, 6)),
  },
];
export const sampleCircuit = (s: Sample): Circuit => ({ name: s.title, snap: s.snap, items: s.items() });

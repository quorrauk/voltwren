// Plain sentences about a circuit: what each part is doing, what to buy, and how to put it together for real.
import type { Reading } from '../sim/circuit';
import { alongWire, amount, circuitKind, hasSides, joins, labels, modelOf, padsOf, valueOf, type Circuit, type Dot, type Item } from './circuit';

const percent = (x: number) => `${Math.round(x * 100)}%`;

/** What a part is doing now, and why. */
export function whatNow(i: Item, r: Reading, hand: number | undefined): string[] {
  if (r.broken) return [r.broken];
  const out: string[] = [], m = modelOf(i), v = r.volts, a = Math.abs(r.amps), flows = a > 2e-6;
  const A = (x: number) => amount(Math.abs(x), 'A'), V = (x: number) => amount(Math.abs(x), 'V');
  if (r.warn) out.push('It is getting too hot. It will burn out soon.');
  switch (m) {
    case 'battery': out.push(flows ? r.amps < 0 ? `It is giving ${A(a)}.` : `${A(a)} is being pushed back into it. Two batteries may be fighting.` : 'Nothing is flowing. There is no full circle from + back to −.'); break;
    case 'resistor': out.push(flows ? `${V(v)} across ${amount(valueOf(i), 'Ω')} lets ${A(a)} through.` : 'No current is going through it.'); if (flows) out.push(`It turns ${amount(r.watts, 'W')} into heat. An ordinary one can take 250 mW.`); break;
    case 'led': out.push(r.doing > 0.02 ? `It is lit, at about ${percent(r.doing)} of full brightness.` : v < -0.3 ? 'It is the wrong way round. Current can only go in at the long leg.' : v > 0.3 ? 'There is some voltage across it, but not enough current to see.' : 'No current is going through it.'); break;
    case 'diode': out.push(a > 1e-5 && v > 0 ? `Current is going through. It keeps about ${V(v)} for itself.` : v < -0.1 ? 'It is blocking, because the voltage is the other way round.' : 'Nothing is pushing current through it.'); break;
    case 'cap': { const full = 0.5 * valueOf(i) * v * v; out.push(Math.abs(v) < 0.05 ? 'It is empty.' : `It is holding ${V(v)}.`); if (a > 5e-6 && full > 0) out.push(r.amps * v > 0 ? 'It is filling up.' : 'It is emptying.'); if (hasSides(i) && v < -0.3) out.push('It is the wrong way round. Its + leg must be the higher one.'); break; }
    case 'npn': case 'pnp': {
      const base = Math.abs(r.legs[0]!), main = Math.abs(r.legs[1]!);
      out.push(base < 1e-7 ? 'It is off. Nothing is flowing at its base.' : `${A(base)} at the base lets ${A(main)} through. That is ${Math.round(main / base)} times as much.`);
      if (base > 1e-6 && main / base < 120) out.push('It is fully on. More at the base would make no difference.');
      break;
    }
    case 'switch': out.push(hand ? `On. ${A(a)} is going through it.` : 'Off.'); break;
    case 'button': case 'touch': out.push(hand ? `Pressed. ${A(a)} is going through it.` : 'Not pressed.'); break;
    case 'changeover': out.push(`Its middle leg is joined to side ${hand ? 'B' : 'A'}.`); break;
    case 'relay': out.push(r.doing > 0.5 ? 'The coil is pulling. The middle contact touches the working contact.' : 'The coil is at rest. The middle contact touches the resting contact.'); out.push(`${A(r.legs[0]!)} is going through the coil. It pulls at about 36 mA.`); break;
    case 'pot': out.push(`The middle leg is ${percent(hand ?? 0.5)} of the way along.`); break;
    case 'ldr': out.push(flows ? `${V(v)} across it lets ${A(a)} through.` : 'No current is going through it.'); break;
    case 'lamp': out.push(r.doing > 0.05 ? `It is glowing, at about ${percent(r.doing)}.` : flows ? 'A little current is going through, but not enough to make it glow.' : 'No current is going through it.'); break;
    case 'motor': out.push(Math.abs(r.doing) > 0.02 ? `It is spinning ${r.doing > 0 ? 'clockwise' : 'the other way'}, at about ${percent(Math.abs(r.doing))} of full speed.` : 'It is still.'); break;
    case 'buzzer': out.push(r.doing > 0 ? 'It is buzzing.' : 'It is quiet.'); break;
    case 'speaker': out.push(r.hz > 15 ? `It is playing ${Math.round(r.hz)} waves a second.` : 'It is quiet. It needs a voltage that keeps changing.'); break;
    case 'fuse': out.push(`${A(a)} is going through. It melts a little above ${amount(valueOf(i), 'A')}.`); break;
    case '555': out.push(r.doing > 0.99 ? 'Its output is high, near the supply voltage.' : r.doing < 0.01 ? 'Its output is low, near 0 V.' : `Its output is going up and down. It is high for ${percent(r.doing)} of the time.`); break;
    case 'wire': break;
  }
  return out;
}

/** What is wrong with the circuit as a whole, if anything. */
export function trouble(c: Circuit): string | null {
  const real = c.items.filter((i) => i.kind !== 'wire');
  if (!real.length) return null;
  if (!real.some((i) => modelOf(i) === 'battery')) return 'There is no battery, so nothing can happen yet.';
  const join = joins(c), at = real.flatMap((i) => padsOf(i).map((d) => ({ i, d: join(d) })));
  for (const i of real) {
    if (modelOf(i) === 'battery' && new Set(padsOf(i).map(join)).size < 2) return `A wire joins both ends of ${labels(c).get(i.id)}. That is a short circuit.`;
    if (padsOf(i).every((d) => at.every((x) => x.i === i || x.d !== join(d)))) return `${labels(c).get(i.id)} isn't joined to anything.`;
  }
  return null;
}

/** "3 × Resistor, 470 Ω" and so on. */
export function partsNeeded(c: Circuit): string[] {
  const n = new Map<string, number>();
  for (const i of c.items) {
    const k = circuitKind(i.kind)!;
    const name = i.kind === 'wire' ? (c.snap ? `Snap wire ${(i.len ?? 1) + 1}` : '') : k.code ? `${k.code}: ${k.name}` : k.kind === 'battery' ? `Battery, ${amount(valueOf(i), 'V')}` : k.unit ? `${k.name}, ${amount(valueOf(i), k.unit)}` : k.colour ? `${k.name}, ${i.colour ?? k.colour}` : k.name;
    if (name) n.set(name, (n.get(name) ?? 0) + 1);
  }
  return [...n].map(([name, many]) => `${many} × ${name}`);
}

/** Which legs meet, in words. Each one is a group of legs to join. */
export function legsToJoin(c: Circuit): string[] {
  const join = joins(c), name = labels(c), at = new Map<string, string[]>();
  for (const i of c.items) if (i.kind !== 'wire') padsOf(i).forEach((d, n) => {
    const k = circuitKind(i.kind)!, leg = modelOf(i) === 'cap' && !hasSides(i) ? 'a leg' : k.legs[n]!, list = at.get(join(d)) ?? [];
    list.push(`${name.get(i.id)} ${leg}`); at.set(join(d), list);
  });
  return [...at.values()].filter((l) => l.length > 1).map((l) => `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
}

/** C5 is the third row down and the fifth hole across. */
export const hole = ([x, y]: Dot) => `${'ABCDEFGHIJKLMNO'[y]}${x + 1}`;
export interface Step { id: string; text: string }
/** Pieces first, then wires, then the batteries, so nothing has power until it is finished. */
export function snapSteps(c: Circuit): Step[] {
  const rank = (i: Item) => (modelOf(i) === 'battery' ? 2 : i.kind === 'wire' ? 1 : 0);
  return [...c.items].sort((a, b) => rank(a) - rank(b) || a.y - b.y || a.x - b.x).map((i) => {
    const k = circuitKind(i.kind)!, at = padsOf(i), name = labels(c).get(i.id);
    if (i.kind === 'wire') { const line = alongWire(i); return { id: i.id, text: `Snap wire ${(i.len ?? 1) + 1} from ${hole(line[0]!)} to ${hole(line.at(-1)!)}.` }; }
    const sides = k.legs[0] === '+' || at.length > 2;
    return { id: i.id, text: `${name} (${k.name}): ${sides ? at.map((d, n) => `${k.legs[n]} on ${hole(d)}`).join(', ') : `from ${hole(at[0]!)} to ${hole(at[1]!)}`}.` };
  });
}

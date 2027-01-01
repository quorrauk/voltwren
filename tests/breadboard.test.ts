import { describe, expect, it } from 'vitest';
import { LESSONS, lessonProject } from '../src/content';
import { READY, readyProject } from '../src/content/ready';
import { starterProject, STARTERS } from '../src/content/starters';
import { BOARD_LIST } from '../src/model/boards';
import { plan, type End } from '../src/model/breadboard';
import { connections } from '../src/model/diagram';
import type { Project } from '../src/model/types';

/** What is joined to what, the way a real breadboard joins it. */
const net = (e: End) => ('pin' in e ? `pin ${e.pin}` : 'part' in e ? `${e.part} ${e.leg}` : '-+='.includes(e.row) ? `rail ${e.row}` : `${e.col} ${'abcde'.includes(e.row) ? 'top' : 'bottom'}`);

function works(p: Omit<Project, 'slug'>, name: string) {
  const { board } = p.meta, made = plan(p.wiring, board);
  expect(made.left, name).toEqual([]);
  const join = new Map<string, string>();
  const root = (x: string): string => (join.has(x) ? root(join.get(x)!) : x);
  const tie = (a: string, b: string) => { const [x, y] = [root(a), root(b)]; if (x !== y) join.set(x, y); };
  const holes = new Set<string>(), resistors: [string, string, string][] = [], legs = new Map<string, string[]>();
  const fill = (e: End) => {
    if (!('col' in e)) return;
    expect(e.col, name).toBeLessThanOrEqual(made.cols);
    const at = `${e.row}${e.col}`;
    if (!'-+='.includes(e.row)) expect(holes.has(at), `${name}: two things in ${at}`).toBe(false);
    holes.add(at);
  };
  const onPin = new Map<string, number>();
  for (const { item: i } of made.steps) {
    if (i.t === 'part') { i.legs.forEach(fill); legs.set(i.part.id, i.legs.map(net)); if (i.part.kind === 'button') { tie(net(i.legs[0]!), net(i.legs[2]!)); tie(net(i.legs[1]!), net(i.legs[3]!)); } continue; }
    fill(i.from); fill(i.to);
    for (const e of [i.from, i.to]) if ('pin' in e) onPin.set(e.pin, (onPin.get(e.pin) ?? 0) + 1);
    if (i.t === 'wire') tie(net(i.from), net(i.to));
    else resistors.push([net(i.from), net(i.to), i.ohms]);
  }
  for (const [pin, n] of onPin) expect(n, `${name}: wires in ${pin}`).toBe(1);
  // No supply is ever joined straight to GND or to the other supply.
  const ends = ['pin GND', 'pin 5V', 'pin 3V3'].map(root);
  expect(new Set(ends).size, name).toBe(3);
  /** Which leg each connection belongs to, for parts that push in. */
  const order: Record<string, number[]> = { led: [0, 1], button: [0, 1], dial: [1, 0, 2], temperature: [1, 0, 2], buzzer: [0, 1] };
  for (const x of p.wiring.parts) {
    const at = legs.get(x.id)!;
    connections(x, board).forEach((c, i) => {
      const goal = root(`pin ${c.to}`);
      if (x.kind === 'light') {
        if (i === 0) expect(root(at[1]!), name).toBe(goal);
        else if (i === 1) expect(root(at[0]!), name).toBe(goal);
        else expect(resistors.some(([a, b, o]) => o === '10 kΩ' && root(a) === root(at[1]!) && root(b) === goal), name).toBe(true);
      } else if (!order[x.kind]) expect(root(`${x.id} ${i}`), `${name}: ${x.name} ${c.label}`).toBe(goal);
      else if (c.via) expect(resistors.some(([a, b, o]) => o === c.via && root(a) === goal && root(b) === root(at[order[x.kind]![i]!]!)), `${name}: resistor`).toBe(true);
      else expect(root(at[order[x.kind]![i]!]!), `${name}: ${x.name} ${c.label}`).toBe(goal);
    });
  }
}

describe('wire-along', () => {
  it('joins every lesson, starter and ready-made project exactly as its pin list says', () => {
    for (const l of LESSONS) works(lessonProject(l), l.id);
    for (const b of BOARD_LIST) {
      for (const s of STARTERS) works(starterProject(s, b), `${s.id} on ${b}`);
      for (const r of READY) works(readyProject(r, b), `${r.id} on ${b}`);
    }
  });
  it('says so when things don\'t fit or have no pin', () => {
    const led = (i: number) => ({ id: `l${i}`, kind: 'led', name: `L${i}`, pins: { signal: String(i) } });
    const many = plan({ parts: Array.from({ length: 12 }, (_, i) => led(i + 2)) }, 'uno');
    expect(many.cols).toBe(63);
    expect(many.left.length).toBeGreaterThan(2);
    expect(plan({ parts: [{ ...led(1), pins: {} }] }, 'uno').left).toEqual(['L1 (no pin chosen)']);
    expect(plan({ parts: [] }, 'uno').steps).toEqual([]);
  });
});

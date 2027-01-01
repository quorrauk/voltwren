import { BOARDS } from './boards';
import { kindOf, powerPin } from './parts';
import { ledOhms, ohmsText } from './sums';
import type { Board, Part, Wiring } from './types';

export interface Wire {
  n: number;
  /** The part's id and which of its connections this is. */
  key: string;
  part: string;
  from: string;
  /** The board pin. */
  to: string;
  colour: 'red' | 'black' | 'signal';
  shade: number;
  via?: string;
  points: [number, number][];
}
export interface Box { part: Part; x: number; y: number; w: number; h: number; rows: { label: string; y: number }[]; side: 'left' | 'right' }
export interface Diagram { width: number; height: number; board: { x: number; y: number; w: number; h: number }; pins: { id: string; x: number; y: number; side: 'left' | 'right'; used: boolean }[]; boxes: Box[]; wires: Wire[] }

/** Each connection a part needs: its own terminal, the board pin, and any resistor on the way. */
export function connections(p: Part, board: Board): { label: string; to: string; via?: string }[] {
  const k = kindOf(p.kind);
  const list = k.terminals.filter((t) => p.pins[t.key]).map((t) => ({ label: t.label, to: p.pins[t.key]!, via: p.kind === 'led' && ledOhms(p) ? ohmsText(ledOhms(p)) : undefined }));
  const plus = powerPin(p, board);
  const names: Record<string, [string, string]> = {
    led: ['', 'short leg'], button: ['', 'other side'], dial: ['one outer leg', 'other outer leg'], light: ['other leg of sensor', '10 kΩ, then'], temperature: ['left leg (flat side to you)', 'right leg'],
    distance: ['Vcc', 'Gnd'], buzzer: ['', '− leg'], servo: ['red wire', 'brown wire'], display: ['VCC', 'GND'], oled: ['VCC', 'GND'], motion: ['VCC', 'GND'], strip: ['5V', 'GND'], other: ['+', '−'],
  };
  const [up, down] = names[p.kind] ?? ['+', '−'];
  if (plus) list.push({ label: up, to: plus, via: undefined });
  list.push(p.kind === 'light' ? { label: 'join with sensor', to: 'GND', via: '10 kΩ' } : { label: down, to: 'GND', via: undefined });
  return list;
}

const ROW = 22, TOP = 40, BOARD_W = 150, BOX_W = 190, LANE = 11;

/** Lays out the board in the middle, with parts on both sides. Every wire gets its own lane, so none overlap. */
export function layOut(w: Wiring, board: Board): Diagram {
  const b = BOARDS[board];
  const sideOf = (id: string) => (b.left.includes(id) ? 'left' : 'right');
  const rowOf = (id: string) => (sideOf(id) === 'left' ? b.left : b.right).indexOf(id);
  const boxes = { left: [] as Part[], right: [] as Part[] };
  for (const p of w.parts) {
    const first = Object.values(p.pins).find(Boolean);
    const want = first ? sideOf(first) : 'right';
    boxes[want].push(p);
  }
  for (const s of ['left', 'right'] as const) boxes[s].sort((x, y) => rowOf(Object.values(x.pins)[0] ?? '') - rowOf(Object.values(y.pins)[0] ?? ''));
  const count = (s: 'left' | 'right') => boxes[s].reduce((n, p) => n + connections(p, board).length, 0);
  // Any wire may need to cross to the far side, over the top of the board.
  const gap = { left: count('left') * LANE + 40, right: count('right') * LANE + 40 };
  const crossing = count('left') + count('right');
  const top = TOP + crossing * 7;
  const x0 = boxes.left.length ? BOX_W + gap.left : 30;
  const bw = { x: x0, y: top, w: BOARD_W, h: Math.max(b.left.length, b.right.length) * ROW + 24 };
  const pinY = (id: string) => top + 12 + ROW / 2 + rowOf(id) * ROW;
  const pins = (['left', 'right'] as const).flatMap((side) => b[side].map((id, i) => ({ id, side, used: false, x: side === 'left' ? bw.x : bw.x + bw.w, y: top + 12 + ROW / 2 + i * ROW })));
  const out: Box[] = [], wires: Wire[] = [];
  let over = 0;
  for (const side of ['left', 'right'] as const) {
    let y = top, lane = 0;
    const bx = side === 'left' ? 0 : bw.x + bw.w + gap.right;
    for (const p of boxes[side]) {
      const cs = connections(p, board);
      const h = 30 + cs.length * ROW + 6;
      const rows = cs.map((c, i) => ({ label: c.via ? `${c.label} (${c.via.replace(", then", "")})` : c.label, y: y + 30 + ROW / 2 + i * ROW }));
      out.push({ part: p, x: bx, y, w: BOX_W, h, rows, side });
      cs.forEach((c, i) => {
        const power = c.to === '5V' || c.to === '3V3', gnd = c.to === 'GND';
        const from: [number, number] = [side === 'left' ? bx + BOX_W : bx, rows[i]!.y];
        const lx = side === 'left' ? bx + BOX_W + 28 + lane * LANE : bx - 28 - lane * LANE;
        lane++;
        // GND is on both sides, so use the near one.
        const near = b[side].includes(c.to) ? side : sideOf(c.to);
        const target = near === side ? top + 12 + ROW / 2 + b[side].indexOf(c.to) * ROW : pinY(c.to);
        const edge = near === 'left' ? bw.x : bw.x + bw.w;
        const pin = pins.find((q) => q.id === c.to && q.side === near);
        if (pin) pin.used = true;
        let points: [number, number][];
        if (near === side) points = [from, [lx, from[1]], [lx, target], [edge, target]];
        else {
          const ty = TOP - 14 + over * 7, far = near === 'left' ? bw.x - 14 - (over % 3) * 5 : bw.x + bw.w + 14 + (over % 3) * 5;
          over++;
          points = [from, [lx, from[1]], [lx, ty], [far, ty], [far, target], [edge, target]];
        }
        wires.push({ n: wires.length + 1, key: `${p.id}:${i}`, part: p.name, from: c.label, to: c.to, via: c.via, colour: power ? 'red' : gnd ? 'black' : 'signal', shade: wires.filter((q) => q.colour === 'signal').length % 5, points });
      });
      y += h + 14;
    }
  }
  const height = Math.max(bw.y + bw.h, ...out.map((q) => q.y + q.h)) + 16;
  return { width: bw.x + bw.w + (boxes.right.length ? gap.right + BOX_W : 30), height, board: bw, pins, boxes: out, wires };
}

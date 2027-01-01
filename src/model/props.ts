// Prop mode: where each light of a strip sits when the strip is part of something you wear.
export type Shape = 'straight' | 'bracelet' | 'visor' | 'reactor' | 'necklace' | 'ring' | 'grid';
export const SHAPES: [Shape, string][] = [['straight', 'Straight strip'], ['bracelet', 'Bracelet'], ['visor', 'Visor'], ['reactor', 'Chest reactor'], ['necklace', 'Necklace'], ['ring', 'Ring'], ['grid', 'Square panel']];
export const shapeOf = (x: string | undefined): Shape => SHAPES.find(([s]) => s === x)?.[0] ?? 'straight';

/** `r` is its size. `back` ones are on the far side, so they are partly hidden. */
export interface Spot { x: number; y: number; r: number; back?: boolean }
/** The picture is 400 wide and 260 high. */
export const WIDE = 400, HIGH = 260;

const round = (cx: number, cy: number, rx: number, ry: number, n: number, i: number, from = -90) => { const a = ((from + (360 * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as const; };
/** No bigger than `most`, and never touching the next one. */
const size = (length: number, n: number, most = 11) => Math.max(1.6, Math.min(most, (length / n) * 0.42));

/** One place for each light, in the order the data reaches them. */
export function spots(shape: Shape, n: number): Spot[] {
  const each = (f: (i: number) => Spot) => Array.from({ length: n }, (_, i) => f(i));
  switch (shape) {
    case 'bracelet': {
      // Starts at the back, where the clasp is, and goes all the way round.
      const r = size(700, n);
      return each((i) => { const [x, y] = round(200, 130, 140, 62, n, i + 0.5); const near = (y - 68) / 124; return { x, y: y + 8, r: r * (0.7 + near * 0.35), ...(y < 130 && { back: true }) }; });
    }
    case 'visor': {
      const r = size(290, n, 12);
      return each((i) => { const t = n === 1 ? 0.5 : i / (n - 1), x = 62 + 276 * t; return { x, y: 112 + 26 * (1 - (2 * t - 1) ** 2), r }; });
    }
    case 'reactor': case 'ring': {
      const R = shape === 'ring' ? 98 : 72, r = size(2 * Math.PI * R, n, 13);
      return each((i) => { const [x, y] = round(200, 130, R, R, n, i); return { x, y, r }; });
    }
    case 'necklace': {
      const r = size(330, n, 10);
      return each((i) => { const t = n === 1 ? 0.5 : i / (n - 1), a = Math.PI * (1 - t); return { x: 200 + 92 * Math.cos(a), y: 84 + 128 * Math.sin(a), r }; });
    }
    case 'grid': {
      // Most panels run like a snake: along one row, then back along the next.
      const across = Math.ceil(Math.sqrt(n)), gap = 220 / across;
      return each((i) => { const row = Math.floor(i / across), c = i % across; return { x: 90 + gap * ((row % 2 ? across - 1 - c : c) + 0.5), y: 20 + gap * (row + 0.5), r: Math.min(14, gap * 0.4) }; });
    }
    case 'straight': {
      const across = Math.min(n, n > 64 ? 32 : 16), rows = Math.ceil(n / across), gap = 380 / across, down = Math.min(gap * 1.15, 240 / rows);
      return each((i) => ({ x: 10 + gap * ((i % across) + 0.5), y: 130 + down * (Math.floor(i / across) - (rows - 1) / 2), r: Math.min(13, gap * 0.4, down * 0.42) }));
    }
  }
}

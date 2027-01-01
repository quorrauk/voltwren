import { expect, it } from 'vitest';
import { HIGH, SHAPES, shapeOf, spots, WIDE } from '../src/model/props';

it('gives every light its own place inside the picture, in every shape', () => {
  for (const [s] of SHAPES) for (const n of [1, 2, 8, 24, 60, 256]) {
    const all = spots(s, n); expect(all.length).toBe(n);
    for (const p of all) { expect(p.x - p.r, `${s} ${n}`).toBeGreaterThanOrEqual(0); expect(p.x + p.r, `${s} ${n}`).toBeLessThanOrEqual(WIDE); expect(p.y - p.r, `${s} ${n}`).toBeGreaterThanOrEqual(0); expect(p.y + p.r, `${s} ${n}`).toBeLessThanOrEqual(HIGH); }
    if (n <= 60) for (let i = 1; i < n; i++) expect(Math.hypot(all[i]!.x - all[i - 1]!.x, all[i]!.y - all[i - 1]!.y), `${s} ${n} ${i}`).toBeGreaterThan(all[i]!.r);
  }
});
it('falls back to a straight strip for a shape it does not know', () => { expect(shapeOf('spaceship')).toBe('straight'); expect(shapeOf(undefined)).toBe('straight'); expect(shapeOf('visor')).toBe('visor'); });

// The manual inside the app: every chapter reads properly, and every link and picture goes somewhere.
import { describe, expect, it } from 'vitest';
import { address, blocks, chapter, MANUAL, picture, pieces, SECTIONS, target, type Block } from '../src/content/manual';

const texts = (all: Block[]): string[] => all.flatMap((b) => (b.is === 'p' || b.is === 'heading' ? [b.text] : b.is === 'list' ? b.items.flatMap(texts) : b.is === 'table' ? [...b.head, ...b.rows.flat()] : []));
const heads = (all: Block[]) => all.flatMap((b) => (b.is === 'heading' ? [b.id] : []));
const parts = (t: string): ReturnType<typeof pieces> => pieces(t).flatMap((p) => (p.is === 'bold' || p.is === 'link' ? [p, ...parts(p.text)] : [p]));

describe('the manual', () => {
  it('has its contents page and 14 chapters, in order', () => {
    expect(MANUAL.map((c) => c.file.slice(0, 2))).toEqual(['RE', ...Array.from({ length: 14 }, (_, i) => String(i + 1).padStart(2, '0'))]);
  });
  it('leaves no Markdown marks on the screen', () => {
    for (const c of MANUAL) for (const t of texts(blocks(c.text))) for (const p of parts(t)) if (p.is === 'text') expect(p.text, c.file).not.toMatch(/\*\*|`|\]\(|^\||^#+ |<\w/);
  });
  it('has the same number of cells in each row of a table', () => {
    for (const c of MANUAL) for (const b of blocks(c.text)) if (b.is === 'table') for (const r of b.rows) expect(r.length, `${c.file}: ${r.join(' | ')}`).toBe(b.head.length);
  });
  it('finds every picture and every link', () => {
    for (const c of MANUAL) for (const t of texts(blocks(c.text))) for (const p of parts(t)) {
      if (p.is === 'image') { expect(picture(p.src), p.src).toBeTruthy(); expect(p.alt).not.toBe(''); }
      if (p.is !== 'link') continue;
      const to = target(c.file, p.to);
      if (!to) expect(address(p.to), p.to).toMatch(/^https:\/\/github\.com\/quorrauk\/voltwren\//);
      else if (to.id) expect(heads(blocks(chapter(to.file)!.text)), `${c.file} → ${p.to}`).toContain(to.id);
    }
  });
  it('searches headings that exist', () => {
    for (const s of SECTIONS) expect(heads(blocks(chapter(s.file)!.text)), s.title).toContain(s.id);
  });
  it('reads lists inside steps, and steps that carry on', () => {
    expect(blocks('1. One\n   - a\n   - b\n\n   ```\n   x\n   ```\n2. Two\n\n![p](images/p.png)\n\n3. Three')).toMatchObject([
      { is: 'list', start: 1, items: [[{ is: 'p' }, { is: 'list', start: null, items: [[{ text: 'a' }], [{ text: 'b' }]] }, { is: 'code', text: 'x' }], [{ text: 'Two' }]] }, { is: 'p' }, { is: 'list', start: 3 },
    ]);
  });
  it('knows where its outside links go', () => {
    expect(address('../security.md')).toBe('https://github.com/quorrauk/voltwren/blob/main/docs/security.md');
    expect(address('../../README.md#work-on-it')).toBe('https://github.com/quorrauk/voltwren/blob/main/README.md#work-on-it');
  });
});

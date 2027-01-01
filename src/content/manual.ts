// The manual in docs/manual, built into the app, so it always matches this version and needs no internet.
const pages = import.meta.glob<string>('../../docs/manual/*.md', { query: '?raw', import: 'default', eager: true });
const images = import.meta.glob<string>('../../docs/manual/images/*.png', { query: '?url', import: 'default', eager: true });
const last = (p: string) => p.slice(p.lastIndexOf('/') + 1);

export interface Chapter { file: string; title: string; text: string }
/** The contents page first, then the chapters in order. */
export const MANUAL: Chapter[] = Object.entries(pages).map(([path, raw]) => {
  const text = raw.replace(/\r/g, '');
  return { file: last(path), title: /^# (.+)$/m.exec(text)![1]!, text };
}).sort((a, b) => (a.file === 'README.md' ? -1 : b.file === 'README.md' ? 1 : a.file.localeCompare(b.file)));
const PICTURES = new Map(Object.entries(images).map(([p, url]) => [last(p), url]));
export const picture = (src: string) => PICTURES.get(last(src));
export const chapter = (file: string) => MANUAL.find((c) => c.file === file);

export type Piece = { is: 'text'; text: string } | { is: 'code'; text: string } | { is: 'bold'; text: string } | { is: 'break' } | { is: 'link'; text: string; to: string } | { is: 'image'; alt: string; src: string };
export type Block =
  | { is: 'heading'; level: number; text: string; id: string } | { is: 'p'; text: string } | { is: 'code'; text: string }
  | { is: 'list'; start: number | null; items: Block[][] } | { is: 'table'; head: string[]; rows: string[][] };

/** The name GitHub gives a heading, so that links work in both places. */
export const headingId = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/ /g, '-');

export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of text.matchAll(/`([^`]+)`|\*\*(.+?)\*\*|!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\(([^)]+)\)|<br>/g)) {
    if (m.index > at) out.push({ is: 'text', text: text.slice(at, m.index) });
    at = m.index + m[0].length;
    out.push(m[1] !== undefined ? { is: 'code', text: m[1] } : m[2] !== undefined ? { is: 'bold', text: m[2] }
      : m[4] !== undefined ? { is: 'image', alt: m[3]!, src: m[4] } : m[6] !== undefined ? { is: 'link', text: m[5]!, to: m[6] } : { is: 'break' });
  }
  if (at < text.length) out.push({ is: 'text', text: text.slice(at) });
  return out;
}
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const ITEM = /^(- |\d+\. )/;

/** Just the Markdown that the manual uses. */
export function blocks(text: string): Block[] {
  const lines = text.split('\n'), out: Block[] = [];
  for (let i = 0; i < lines.length; ) {
    const l = lines[i]!;
    if (!l.trim()) { i++; continue; }
    const h = /^(#{1,6}) (.+)$/.exec(l);
    if (h) { out.push({ is: 'heading', level: h[1]!.length, text: h[2]!, id: headingId(h[2]!) }); i++; continue; }
    if (l.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.startsWith('```'); i++) code.push(lines[i]!);
      out.push({ is: 'code', text: code.join('\n') }); i++; continue;
    }
    if (l.startsWith('|')) {
      const rows: string[][] = [];
      while (lines[i]?.startsWith('|')) rows.push(cells(lines[i++]!));
      out.push({ is: 'table', head: rows[0]!, rows: rows.slice(2) }); continue;
    }
    const mark = ITEM.exec(l)?.[0];
    if (mark) {
      const bullet = mark === '- ', same = (x?: string) => { const m = x && ITEM.exec(x)?.[0]; return !!m && (m === '- ') === bullet; };
      const items: Block[][] = [];
      while (same(lines[i])) {
        const inside = [lines[i]!.replace(ITEM, '')];
        for (i++; i < lines.length && (/^ {2,}/.test(lines[i]!) || (!lines[i]!.trim() && /^ {2,}/.test(lines[i + 1] ?? ''))); i++) inside.push(lines[i]!.replace(bullet ? /^ {2}/ : /^ {1,3}/, ''));
        items.push(blocks(inside.join('\n')));
        if (!lines[i]?.trim() && same(lines[i + 1])) i++;
      }
      out.push({ is: 'list', start: bullet ? null : parseInt(mark), items }); continue;
    }
    const para = [l];
    for (i++; i < lines.length && lines[i]!.trim() && !/^(#{1,6} |```|\||- |\d+\. )/.test(lines[i]!); i++) para.push(lines[i]!);
    out.push({ is: 'p', text: para.join(' ') });
  }
  return out;
}

/** Where a link in the manual goes: another place in it, or outside the app. */
export function target(from: string, to: string): { file: string; id: string } | null {
  const [file, id = ''] = to.split('#') as [string, string?];
  const f = file || from;
  return chapter(f) ? { file: f, id } : null;
}
/** The web address of something outside the manual. */
export const address = (to: string) => (/^https:/.test(to) ? to : `https://github.com/quorrauk/voltwren/blob/main/${to.replace(/^(\.\.\/)+/, (up) => (up.length === 3 ? 'docs/' : ''))}`);

export interface Section { file: string; chapter: string; title: string; id: string; text: string }
/** Every heading with the words under it, for searching. */
export const SECTIONS: Section[] = MANUAL.flatMap((c) => c.text.replace(/^```[\s\S]*?^```/gm, (x) => x.replace(/^#/gm, ' #')).split(/^(?=#{1,3} )/m).filter((s) => s.startsWith('#')).map((s) => {
  const end = s.indexOf('\n'), title = s.slice(0, end < 0 ? undefined : end).replace(/^#+ /, '');
  return { file: c.file, chapter: c.title, title, id: headingId(title), text: end < 0 ? '' : s.slice(end).replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`|#]|<br>/g, ' ') };
}));

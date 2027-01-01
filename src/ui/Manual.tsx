import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { address, blocks, chapter, MANUAL, picture, pieces, SECTIONS, target, type Block } from '../content/manual';
import { manualAt } from '../state';
import { best, score } from './Help';

/** The app opens no web pages, so links that leave it show their address. */
function Text({ text, from }: { text: string; from: string }) {
  return <>{pieces(text).map((p, i) => {
    if (p.is === 'text') return p.text;
    if (p.is === 'code') return <code key={i}>{p.text}</code>;
    if (p.is === 'bold') return <b key={i}><Text text={p.text} from={from} /></b>;
    if (p.is === 'break') return <br key={i} />;
    if (p.is === 'image') return <img key={i} src={picture(p.src)} alt={p.alt} />;
    const to = target(from, p.to);
    return to ? <a key={i} href="#" onClick={(e) => { e.preventDefault(); manualAt.value = to; }}><Text text={p.text} from={from} /></a> : <span key={i}><Text text={p.text} from={from} /> (<code>{address(p.to)}</code>)</span>;
  })}</>;
}
function Blocks({ all, from }: { all: Block[]; from: string }) {
  const say = (text: string) => <Text text={text} from={from} />;
  return <>{all.map((b, i) => {
    if (b.is === 'heading') {
      const H = `h${Math.min(b.level, 4)}` as 'h2';
      return <H key={i} data-id={b.id} tabIndex={-1}>{say(b.text)}</H>;
    }
    if (b.is === 'p') return <p key={i}>{say(b.text)}</p>;
    if (b.is === 'code') return <pre key={i}><code>{b.text}</code></pre>;
    if (b.is === 'table') return <div key={i} class="wide" tabIndex={0} role="region" aria-label={`Table: ${b.head.join(', ')}`}><table><thead><tr>{b.head.map((c, n) => <th key={n} scope="col">{say(c)}</th>)}</tr></thead><tbody>{b.rows.map((r, n) => <tr key={n}>{r.map((c, m) => <td key={m}>{say(c)}</td>)}</tr>)}</tbody></table></div>;
    const items = b.items.map((x, n) => <li key={n}>{x[0]?.is === 'p' ? <>{say(x[0].text)}<Blocks all={x.slice(1)} from={from} /></> : <Blocks all={x} from={from} />}</li>);
    return b.start === null ? <ul key={i}>{items}</ul> : <ol key={i} start={b.start}>{items}</ol>;
  })}</>;
}

/** The manual, on its own page or in the Help tab beside the code. */
export function Manual() {
  const at = manualAt.value ?? { file: 'README.md', id: '' }, c = chapter(at.file) ?? MANUAL[0]!, n = MANUAL.indexOf(c);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null), first = useRef(true);
  // With the new chapter, not after it, so that it never wipes what is typed next.
  useLayoutEffect(() => setQ(''), [manualAt.value]);
  useEffect(() => {
    if (first.current && !at.id) { first.current = false; return; }
    first.current = false;
    // After the search results have gone.
    requestAnimationFrame(() => {
      const h = box.current?.querySelector<HTMLElement>(at.id ? `[data-id="${CSS.escape(at.id)}"]` : '[data-id]');
      let pane = box.current?.parentElement;
      while (pane && !/auto|scroll/.test(getComputedStyle(pane).overflowY)) pane = pane.parentElement;
      if (!h) return;
      // The Help tab scrolls by itself. On its own page, the whole window does.
      const top = pane ? pane.getBoundingClientRect().top : 0, moves = pane ?? document.documentElement;
      moves.scrollTop = at.id ? moves.scrollTop + h.getBoundingClientRect().top - top - 12 : 0;
      h.focus({ preventScroll: true });
    });
  }, [manualAt.value]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? best(SECTIONS, (s) => score(words, s.title, s.text)).slice(0, 20) : [];
  const go = (file: string, id = '') => () => (manualAt.value = { file, id });
  return (
    <div class="manual" ref={box}>
      <label class="search">Search the manual<input type="search" value={q} placeholder="Try: resistor, upload, backup" onInput={(e) => setQ(e.currentTarget.value)} /></label>
      {words.length > 0 && (found.length ? <ul class="found">{found.map((s) => <li key={s.file + s.id + s.title}><button onClick={go(s.file, s.id)}>{s.title}</button> <small>{s.chapter}</small></li>)}</ul> : <p>Nothing found for "{q}". Try one word.</p>)}
      <div hidden={words.length > 0}>
        <label class="pick">Chapter <select value={c.file} onChange={(e) => go(e.currentTarget.value)()}>{MANUAL.map((x, i) => <option key={x.file} value={x.file}>{i ? x.title : 'Contents'}</option>)}</select></label>
        <article key={c.file}><Blocks all={blocks(c.text)} from={c.file} /></article>
        <div class="row">{n > 0 && <button onClick={go(MANUAL[n - 1]!.file)}>Back: {n > 1 ? MANUAL[n - 1]!.title : 'Contents'}</button>}{MANUAL[n + 1] && <button class="go" onClick={go(MANUAL[n + 1]!.file)}>Next: {MANUAL[n + 1]!.title}</button>}</div>
      </div>
    </div>
  );
}
export const ManualPage = () => <div class="page"><Manual /></div>;

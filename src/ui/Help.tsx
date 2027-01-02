import { useEffect, useState } from 'preact/hooks';
import { COMMANDS, commandFor, type Command } from '../content/commands';
import { explainLine } from '../content/explain';
import { HELP, type Topic } from '../content/help';
import { cursor, explained, helpTopic, manualAt, page, project } from '../state';
import { Manual } from './Manual';

function Body({ text }: { text: string }) {
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; ) {
    const mark = /^(- |1\. )/.exec(lines[i]!)?.[1];
    if (!mark) {
      out.push(<p key={i}>{lines[i++]}</p>);
      continue;
    }
    const at = i, items: string[] = [];
    while (lines[i]?.startsWith(mark)) items.push(lines[i++]!.slice(mark.length));
    const lis = items.map((t) => <li key={t}>{t}</li>);
    out.push(mark === '- ' ? <ul key={at}>{lis}</ul> : <ol key={at}>{lis}</ol>);
  }
  return <>{out}</>;
}
const TopicView = ({ t, open }: { t: Topic; open: boolean }) => <details open={open}><summary>{t.title}</summary><Body text={t.body} /></details>;

export const CommandView = ({ c }: { c: Command }) => (
  <article class="command">
    <h3><code>{c.use}</code></h3>
    <p>{c.what}</p>
    {c.example && <pre><code>{c.example}</code></pre>}
    {c.tip && <p class="tip"><b>Tip:</b> {c.tip}</p>}
  </article>
);

export const score = (words: string[], title: string, text: string) => {
  const t = title.toLowerCase(), b = text.toLowerCase();
  return words.every((w) => t.includes(w) || b.includes(w)) ? words.reduce((n, w) => n + (t === w ? 9 : t.includes(w) ? 4 : 1), 0) : 0;
};
export const best = <T,>(all: T[], f: (x: T) => number) => all.map((x) => [f(x), x] as const).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).map(([, x]) => x);

export function Help({ lang }: { lang?: 'cpp' | 'python' }) {
  const [q, setQ] = useState(helpTopic.value ?? '');
  // Search everything can open this page on one topic.
  useEffect(() => { if (helpTopic.value !== null) { setQ(helpTopic.value); helpTopic.value = null; } }, [helpTopic.value]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const topics = words.length ? best(HELP, (t) => score(words, t.title, t.body)) : HELP;
  const commands = words.length ? best(COMMANDS.filter((c) => !lang || c.lang === lang), (c) => score(words, c.name, `${c.use} ${c.what}`)) : [];
  return (
    <>
      <label class="search">Search the help<input type="search" value={q} placeholder="Try: graph, button, driver" onInput={(e) => setQ(e.currentTarget.value)} /></label>
      {words.length > 0 && !topics.length && !commands.length && <p>Nothing found for "{q}". Try one word.</p>}
      {commands.slice(0, 12).map((c) => <CommandView key={c.lang + c.name} c={c} />)}
      {topics.map((t) => <TopicView key={t.id + (words.length > 0)} t={t} open={words.length > 0 && topics.length < 3} />)}
      {!words.length && (['cpp', 'python'] as const).filter((x) => !lang || x === lang).map((x) => (
        <details key={x}><summary>Every {x === 'cpp' ? 'Arduino C++' : 'MicroPython'} command</summary>{COMMANDS.filter((c) => c.lang === x).map((c) => <CommandView key={c.name} c={c} />)}</details>
      ))}
    </>
  );
}
export const HelpPage = () => <div class="page"><h1>Help</h1><p class="lead">All of this works without the internet.</p><p>These are short answers. <button onClick={() => (page.value = 'manual')}>Read the manual</button></p><Help /></div>;

/** Turns `backticks` into code. */
const Ticks = ({ text }: { text: string }) => <>{text.split('`').map((x, i) => (i % 2 ? <code key={i}>{x}</code> : x))}</>;

/** The line that the cursor is on, in plain English. It follows the cursor. */
function ThisLine() {
  const p = project.value!, at = cursor.value;
  if (!at || p.files[at.file] === undefined) return <p class="line-words">Click any line of code, and this says what it does.</p>;
  const e = explainLine(p, at.file, at.line), code = p.files[at.file]!.split('\n')[at.line - 1]?.trim();
  return (
    <section class="line-words" aria-live="polite" aria-label="This line">
      <h2>Line {at.line}</h2>
      {code && <pre><code>{code}</code></pre>}
      {e.lines.map((t) => <p key={t}><Ticks text={t} /></p>)}
      {e.note && <p><small>The note on it says: {e.note}</small></p>}
      <small>Click another line to read about that one.</small>
    </section>
  );
}

/** The Help tab beside the editor, with the word the person asked about on top. */
export function HelpPanel() {
  const lang = project.value!.meta.lang;
  const word = explained.value;
  const c = word ? commandFor(word, lang) : undefined;
  if (manualAt.value) return <><button onClick={() => (manualAt.value = null)}>Close the manual</button><Manual /></>;
  return (
    <>
      <button onClick={() => (manualAt.value = { file: 'README.md', id: '' })}>Read the manual</button>
      <ThisLine />
      {word && (c ? <CommandView c={c} /> : <p><b>{word}</b> isn't a built-in command. It is probably a name made in this program, or it comes from a library. Look for the line where it first appears.</p>)}
      <Help lang={lang} />
    </>
  );
}

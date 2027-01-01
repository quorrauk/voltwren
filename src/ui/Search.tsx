import { options } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { core, type Listed } from '../bridge';
import { LESSONS } from '../content';
import { COURSE } from '../content/course';
import { SAMPLES } from '../content/circuits';
import { COMMANDS } from '../content/commands';
import { HELP } from '../content/help';
import { SECTIONS } from '../content/manual';
import { READY } from '../content/ready';
import { starterProject, STARTERS } from '../content/starters';
import { attempt, backToWorking, boardName, change, checkBoard, create, diagnose, explained, helpTopic, leave, manualAt, openLesson, page, project, run, running, searching, settings, show, stop, swapColours, tab, upload, type Page, type Tab } from '../state';
import { openSample } from './Circuits';
import { best, score } from './Help';
import { makeReady, myBoard } from './Ready';

interface Found { group: string; name: string; more?: string; act: () => unknown }

/** Everything the person could be looking for. */
function everything(projects: Listed[]): Found[] {
  const p = project.value, out: Found[] = [];
  const add = (group: string, name: string, act: () => unknown, more = '') => out.push({ group, name, act, more });
  /** Closes the open project first, which saves it. False if the person chose to stay. */
  const away = async () => { if (project.value) await leave(); return !project.value; };
  const to = (x: Page) => () => (page.value = x), open = (t: Tab) => () => { page.value = 'project'; tab.value = t; };
  if (p) {
    const here = (f: () => unknown) => () => { page.value = 'project'; return f(); };
    if (running.value === 'no') add('Do', 'Run in the simulator', here(() => run()), 'start play test go');
    else add('Do', 'Stop', stop, 'end halt');
    add('Do', 'Upload to my board', here(() => upload()), 'send flash put program');
    add('Do', 'Run one line at a time', here(() => run(true)), 'step debug slow');
    add('Do', 'Why isn\'t it working?', here(() => { tab.value = 'doctor'; return diagnose(); }), 'help broken fix problem error wrong');
    add('Do', 'Go back to the last version that worked', here(backToWorking), 'undo restore');
    add('Do', 'Check my board', here(() => checkBoard()), 'usb cable port driver connect');
    for (const [t, name, more] of [['bench', 'Bench', 'simulator parts graph multimeter current rewind live twin'], ['wiring', 'Wiring and pin list', 'parts diagram add shopping battery resistor'], ['along', 'Wire it up, step by step', 'breadboard build wires holes'], ['notes', 'Notes', 'write describe'], ['history', 'History', 'versions undo'], ['log', 'Invention log', 'patent photos'], ...(p.meta.lang === 'cpp' ? [['libraries', 'Libraries', 'install add code']] : []), ['lights', 'Design a light show', 'strip neopixel colours pattern']] as [Tab, string, string][]) add('Open', name, open(t), more);
  }
  for (const [x, name, more] of [['home', 'Home', 'all projects my files'], ['learn', 'Learn', 'lessons course start beginner'], ['circuits', 'Circuits', 'no board battery transistor 555 snap kit electronics capacitor relay'], ['samples', 'Ready-made projects', 'samples examples ideas'], ['bugs', 'Fix the Bug', 'puzzles'], ['parts', 'Parts drawer', 'what can i build own'], ['guide', 'First-run guide', 'blink first board start setup'], ['badges', 'Badges', 'progress'], ['manual', 'Manual', 'guide book instructions how to'], ['help', 'Help', ''], ['settings', 'Settings', 'secrets wifi password backup update version']] as [Page, string, string][]) add('Open', name, to(x), more);
  const s = settings.value;
  add('Change', 'Light or dark theme', swapColours, 'colours night mode');
  add('Change', `Bigger text (now ${s.textSize}%)`, () => change({ textSize: Math.min(200, s.textSize + 10) }), 'size zoom large font');
  add('Change', `Smaller text (now ${s.textSize}%)`, () => change({ textSize: Math.max(80, s.textSize - 10) }), 'size zoom font');
  add('Change', `${s.easyFont ? 'Turn off' : 'Turn on'} the dyslexia-friendly font`, () => change({ easyFont: !s.easyFont }), 'opendyslexic reading');
  add('Change', `${s.roomy ? 'Turn off' : 'Turn on'} more space between lines`, () => change({ roomy: !s.roomy }), 'spacing reading');
  for (const x of projects) if (x.slug !== p?.slug) add('My projects', x.meta.name, async () => { if (await away()) await attempt('The project could not be opened', async () => show(await core.openProject(x.slug))); }, boardName(x.meta.board));
  for (const r of READY) add('Make', r.name, async () => { if (await away()) await makeReady(r.id, myBoard()); }, r.what);
  for (const x of SAMPLES) add('Circuits', x.title, () => { openSample(x); page.value = 'circuits'; }, `${x.about} ${x.book ? 'make electronics book' : 'snap kit'}`);
  for (const t of COURSE) add('Build it yourself', t.title, to('learn'), `${t.what} ${t.teaches} tutorial course type`);
  for (const l of LESSONS) add(l.set === 'bug' ? 'Fix the Bug' : l.set === 'learn' ? 'Lessons' : 'Samples', l.title, async () => { if (await away()) await openLesson(l); }, l.intro);
  for (const x of STARTERS) add('Code from a part', x.name, async () => { if (!(await away())) return; const made = starterProject(x, myBoard()); await create(made.meta, made.wiring, made.files); tab.value = 'wiring'; }, x.does);
  for (const t of HELP) add('Help', t.title, () => { manualAt.value = null; helpTopic.value = t.title; if (p && page.value === 'project') { explained.value = null; tab.value = 'help'; } else page.value = 'help'; }, t.body);
  for (const s of SECTIONS) add('Manual', s.title, () => { manualAt.value = { file: s.file, id: s.id }; if (p && page.value === 'project') { explained.value = null; tab.value = 'help'; } else page.value = 'manual'; }, `${s.chapter} ${s.text}`);
  if (p) for (const c of COMMANDS) if (c.lang === p.meta.lang) add('Code word', c.name, () => { page.value = 'project'; manualAt.value = null; explained.value = c.name; helpTopic.value = null; tab.value = 'help'; }, `${c.use} ${c.what}`);
  return out;
}

/** One box that finds anything. Ctrl+K opens it. */
export function Search() {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [mine, setMine] = useState<Listed[]>([]);
  const box = useRef<HTMLDialogElement>(null);
  const open = searching.value;
  useLayoutEffect(() => {
    if (open) { setQ(''); setAt(0); box.current!.showModal(); void core.listProjects().then(setMine, () => {}); }
  }, [open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      e.stopPropagation();
      if (document.querySelector('dialog[open]')) return;
      // Draws the box at once, not a moment later, so that the next key goes into it.
      const wait = options.debounceRendering;
      options.debounceRendering = (draw) => draw();
      try { searching.value = true; } finally { options.debounceRendering = wait; }
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, []);
  const all = useMemo(() => (open ? everything(mine) : []), [open, mine, project.value, running.value, settings.value]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = (words.length ? best(all, (x) => score(words, x.name, x.more ?? '') * (x.group === 'Do' ? 2 : 1)) : all.filter((x) => x.group === 'Do' || x.group === 'Open')).slice(0, 12);
  const pick = (x?: Found) => { if (!x) return; searching.value = false; void x.act(); };
  if (!open) return null;
  return (
    <dialog ref={box} class="finder" aria-label="Search everything" onCancel={(e) => { e.preventDefault(); searching.value = false; }} onClick={(e) => e.target === box.current && (searching.value = false)}>
          <input autofocus type="search" {...({ role: 'combobox' } as object)} aria-expanded="true" aria-controls="finder-list" aria-activedescendant={list[at] ? `found-${at}` : undefined} aria-label="Search everything" placeholder="Type what you want, such as upload or servo" value={q}
            onInput={(e) => { setQ(e.currentTarget.value); setAt(0); }}
            onKeyDown={(e) => {
              const way = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
              if (way) { e.preventDefault(); setAt((at + way + list.length) % Math.max(1, list.length)); }
              if (e.key === 'Enter') { e.preventDefault(); pick(list[at]); }
            }} />
          <ul id="finder-list" role="listbox" aria-label="Found">{list.map((x, i) => <li key={x.group + x.name} id={`found-${i}`} role="option" aria-selected={i === at} onPointerMove={() => at !== i && setAt(i)} onClick={() => pick(x)}><b>{x.name}</b><small>{x.group}</small></li>)}</ul>
          {!list.length && <p>Nothing found for "{q}". Try one word.</p>}
          <small>Up and down to choose, Enter to open, Escape to close.</small>
    </dialog>
  );
}

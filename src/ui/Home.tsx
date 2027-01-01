import { useEffect, useState } from 'preact/hooks';
import { core, sentence, type Listed } from '../bridge';
import { blankFiles, lessonById } from '../content';
import { BOARD_LIST, BOARDS } from '../model/boards';
import type { Board, Lang } from '../model/types';
import { ask, attempt, backupTrouble, boardName, create, done, leave, openLesson, page, project, say, show, tell } from '../state';
import { openShared } from './App';

export function Home() {
  const [all, setAll] = useState<Listed[] | null>(null);
  const [making, setMaking] = useState(false);
  const [safe, setSafe] = useState(true);
  useEffect(() => void core.backupState().then((s) => setSafe(s.ready && !!s.folder), () => {}), []);
  const load = () => attempt('Your projects could not be listed', async () => setAll(await core.listProjects()));
  useEffect(() => void load(), []);
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const seen = (all ?? []).filter((p) => { const text = `${p.meta.name} ${about(p)}`.toLowerCase(); return words.every((w) => text.includes(w)); });
  const chosen = (all ?? []).filter((p) => picked.has(p.slug)), everySeen = seen.length > 0 && seen.every((p) => picked.has(p.slug));
  const tick = (list: Listed[], on: boolean) => { const next = new Set(picked); for (const p of list) if (on) next.add(p.slug); else next.delete(p.slug); setPicked(next); };
  const [busy, setBusy] = useState(false);
  const bin = async () => {
    const n = chosen.length, one = n === 1;
    // Every name is in the question, because a search can hide some of the ticked ones.
    if (!(await ask({
      title: one ? `Move "${chosen[0]!.meta.name}" to the Recycle Bin?` : `Move ${n} projects to the Recycle Bin?`,
      body: <>{!one && <ul class="names">{chosen.map((p) => <li key={p.slug}>{p.meta.name}</li>)}</ul>}<p>{one ? 'The whole project folder goes, with its log and history.' : 'The whole folder of each project goes, with its log and history.'} You can get {one ? 'it' : 'them'} back from the Recycle Bin.</p></>,
      yes: one ? 'Move it' : `Move all ${n}`, no: one ? 'Keep it' : 'Keep them', danger: true,
    }))) return;
    setBusy(true);
    try {
      // An open project would save itself again after its folder had gone.
      if (project.value && picked.has(project.value.slug)) { await leave(); if (project.value) return; }
      const stuck: { name: string; why: string }[] = [], left = new Set<string>();
      for (const p of chosen) await core.deleteProject(p.slug).catch((e) => { stuck.push({ name: p.meta.name, why: sentence(e) }); left.add(p.slug); });
      setPicked(left);
      await load();
      if (n > stuck.length) say(n - stuck.length === 1 ? 'Moved 1 project to the Recycle Bin.' : `Moved ${n - stuck.length} projects to the Recycle Bin.`);
      if (stuck.length) void tell(stuck.length === 1 ? 'One project was not moved' : `${stuck.length} projects were not moved`, <ul>{stuck.map((s) => <li key={s.name}><b>{s.name}</b> {s.why}</li>)}</ul>);
    } finally { setBusy(false); }
  };
  const first = lessonById('learn-blink')!;
  return (
    <div class="page">
      <header class="row">
        <h1>Your projects</h1>
        <button class="go" onClick={() => setMaking(true)}>New project</button>
        <button onClick={() => (page.value = 'guide')}>First-run guide</button>
        <button onClick={() => void openShared()}>Open a shared project</button>
      </header>
      {backupTrouble.value ? <p class="bad" role="status">Your projects could not be backed up. {backupTrouble.value}</p>
        : !safe && !!all?.length && <p class="offer">Your projects are only on this computer. <button onClick={() => (page.value = 'settings')}>Set up backups</button></p>}
      {making && <NewProject close={() => setMaking(false)} />}
      {all?.length === 0 && (
        <section class="hello">
          <h2>Write your first program</h2>
          <p>It takes about five minutes. You don't need a board: it runs on this computer.</p>
          <div class="row">
            <button class="go" onClick={() => (page.value = 'learn')}>Build it yourself, line by line</button>
            <button onClick={() => void openLesson(first)}>Start the first lesson</button>
            <button onClick={() => (page.value = 'guide')}>I have a board: guide me</button>
            <button onClick={() => (page.value = 'samples')}>Ready-made projects</button>
          </div>
        </section>
      )}
      {!!all?.length && (
        <div class="row picker">
          <input type="search" aria-label="Search your projects" placeholder="Search your projects" value={find} onInput={(e) => setFind(e.currentTarget.value)} />
          <label class="tick"><input type="checkbox" checked={everySeen} disabled={!seen.length || busy} onChange={(e) => tick(seen, e.currentTarget.checked)} /> Select all{words.length ? ' found' : ''}</label>
          <button class="danger" disabled={!chosen.length || busy} onClick={() => void bin()}>{busy ? 'Moving…' : chosen.length ? `Delete ${chosen.length}…` : 'Delete…'}</button>
          <span class="sr" role="status">{words.length ? `${seen.length} found. ` : ''}{chosen.length ? `${chosen.length} selected.` : ''}</span>
        </div>
      )}
      {!!all?.length && !seen.length && <p>No project matches "{find}".</p>}
      <ul class="list">
        {seen.map((p) => (
          <li key={p.slug} class="pickable">
            <input type="checkbox" aria-label={`Select ${p.meta.name}`} checked={picked.has(p.slug)} disabled={busy} onChange={(e) => tick([p], e.currentTarget.checked)} />
            <button class="open" onClick={() => void attempt('The project could not be opened', async () => show(await core.openProject(p.slug)))}>
              <b>{p.meta.name}</b>
              <span>{about(p)}</span>
              <span>{when(p.changed)}</span>
              {p.meta.lesson && done.value.has(p.meta.lesson) && <span class="ok">Finished</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
const about = (p: Listed) => `${boardName(p.meta.board)}, ${p.meta.lang === 'cpp' ? 'Arduino C++' : 'MicroPython'}`;
const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function NewProject({ close }: { close: () => void }) {
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  useEffect(() => void core.projectsFolder().then((f) => setFolder(f.folder), () => {}), []);
  const [board, setBoard] = useState<Board>('uno');
  const [lang, setLang] = useState<Lang>('cpp');
  const real: Lang = BOARDS[board].python ? lang : 'cpp';
  const meta = { name: name.trim(), board, lang: real, libs: [], maybePatent: false, lesson: null };
  return (
    <form class="card form" onSubmit={(e) => { e.preventDefault(); void create(meta, { parts: [] }, blankFiles(board, real)); }}>
      <label>Name<input autofocus required maxLength={60} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
      <fieldset>
        <legend>Board</legend>
        {BOARD_LIST.map((b) => <label key={b}><input type="radio" name="board" checked={board === b} onChange={() => setBoard(b)} /> <span>{BOARDS[b].name} <small>{BOARDS[b].about}</small></span></label>)}
      </fieldset>
      <fieldset>
        <legend>Language</legend>
        <label><input type="radio" name="lang" checked={real === 'cpp'} onChange={() => setLang('cpp')} /> Arduino C++</label>
        <label><input type="radio" name="lang" disabled={!BOARDS[board].python} checked={real === 'python'} onChange={() => setLang('python')} /> MicroPython</label>
        {!BOARDS[board].python && <small>{board === 'uno' ? 'The Uno is too small to run MicroPython.' : 'Voltwren can only put MicroPython on the original ESP32 so far.'}</small>}
      </fieldset>
      {folder && <p>Saved in <code>{folder}</code>. <button type="button" onClick={() => (page.value = 'settings')}>Change the folder</button></p>}
      <div class="row">
        <button class="go" type="submit">Make it</button>
        <button type="button" onClick={async () => {
          const p = await attempt('The sketch could not be opened', () => core.importSketch(board));
          if (p) show(p);
        }}>Open an Arduino sketch instead</button>
        <button type="button" onClick={close}>Cancel</button>
      </div>
    </form>
  );
}

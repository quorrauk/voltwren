import { useEffect, useState } from 'preact/hooks';
import { core, type Listed } from '../bridge';
import { blankFiles, lessonById } from '../content';
import { BOARD_LIST, BOARDS } from '../model/boards';
import type { Board, Lang } from '../model/types';
import { attempt, backupTrouble, boardName, create, done, openLesson, page, show } from '../state';
import { openShared } from './App';

export function Home() {
  const [all, setAll] = useState<Listed[] | null>(null);
  const [making, setMaking] = useState(false);
  const [safe, setSafe] = useState(true);
  useEffect(() => void core.backupState().then((s) => setSafe(s.ready && !!s.folder), () => {}), []);
  const load = () => attempt('Your projects could not be listed', async () => setAll(await core.listProjects()));
  useEffect(() => void load(), []);
  const first = lessonById('learn-blink')!;
  return (
    <div class="page">
      <header class="row">
        <h1>Projects</h1>
        <button class="go" onClick={() => setMaking(true)}>New project</button>
        <button onClick={() => (page.value = 'guide')}>First-run guide</button>
        <button onClick={() => void openShared()}>Open a shared project</button>
      </header>
      {backupTrouble.value ? <p class="bad" role="status">Your projects could not be backed up. {backupTrouble.value}</p>
        : !safe && !!all?.length && <p class="offer">Your projects are only on this computer. <button onClick={() => (page.value = 'settings')}>Set up backups</button></p>}
      {making && <NewProject close={() => setMaking(false)} />}
      {all?.length === 0 && (
        <section class="hello">
          <h2>Make a light blink</h2>
          <p>Your first program takes about five minutes. You don't need a board: it runs on this computer.</p>
          <div class="row">
            <button class="go" onClick={() => void openLesson(first)}>Start the first lesson</button>
            <button onClick={() => (page.value = 'guide')}>I have a board: guide me</button>
            <button onClick={() => (page.value = 'samples')}>Ready-made projects</button>
          </div>
        </section>
      )}
      <ul class="list">
        {all?.map((p) => (
          <li key={p.slug}>
            <button class="open" onClick={() => void attempt('The project could not be opened', async () => show(await core.openProject(p.slug)))}>
              <b>{p.meta.name}</b>
              <span>{boardName(p.meta.board)}, {p.meta.lang === 'cpp' ? 'Arduino C++' : 'MicroPython'}</span>
              <span>{when(p.changed)}</span>
              {p.meta.lesson && done.value.has(p.meta.lesson) && <span class="ok">Finished</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function NewProject({ close }: { close: () => void }) {
  const [name, setName] = useState('');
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

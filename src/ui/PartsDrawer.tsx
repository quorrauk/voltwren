import { useEffect, useState } from 'preact/hooks';
import { core, type OwnPart } from '../bridge';
import { LESSONS } from '../content';
import { boardIn, starterFor, starterProject, STARTERS, type Starter } from '../content/starters';
import type { Lesson } from '../content/types';
import { BOARD_LIST, samePins } from '../model/boards';
import { KINDS, kindOf } from '../model/parts';
import type { Board } from '../model/types';
import { attempt, boardName, change, create, openLesson, say, settings, tab } from '../state';

/** Boards that can run a lesson: its own, or one with the same pins. */
const runs = (have: Set<string>, l: Lesson) => BOARD_LIST.some((b) => have.has(`board-${b}`) && samePins(b, l.board));

export function PartsDrawer() {
  const have = new Set(settings.value.parts);
  const flip = (id: string) => change({ parts: have.has(id) ? [...have].filter((x) => x !== id) : [...have, id] });
  const missing = (l: Lesson) => [...new Set(l.parts.map((p) => p.kind))].filter((k) => !have.has(k)).map((k) => kindOf(k).name).concat(runs(have, l) ? [] : [boardName(l.board)]);
  const all = LESSONS.filter((l) => l.set !== 'bug' && l.parts.length).map((l) => ({ l, need: missing(l) }));
  const groups = [['You can build these now', all.filter((x) => !x.need.length)], ['One thing short', all.filter((x) => x.need.length === 1)]] as const;
  return (
    <div class="page">
      <h1>Parts drawer</h1>
      <p class="lead">Tick what you own. Voltwren finds projects you can build with it. You can simulate every project without owning anything.</p>
      <Starters />
      <h2>What can I build?</h2>
      <fieldset class="ticks">
        <legend>What I have</legend>
        {BOARD_LIST.map((b) => <label key={b}><input type="checkbox" checked={have.has(`board-${b}`)} onChange={() => flip(`board-${b}`)} /> {boardName(b)}</label>)}
        {KINDS.filter((k) => k.kind !== 'other').map((k) => <label key={k.kind}><input type="checkbox" checked={have.has(k.kind)} onChange={() => flip(k.kind)} /> {k.name}</label>)}
      </fieldset>
      {have.size > 0 && groups.map(([title, list]) => (
        <section key={title}>
          <h2>{title}</h2>
          {list.length === 0 && <p>Nothing yet.</p>}
          <ul class="list lessons">
            {list.map(({ l, need }) => (
              <li key={l.id}><button class="open" onClick={() => void openLesson(l)}><b>{l.title}</b><span class="wide">{l.intro}</span>{need[0] && <span>You need: {need[0]}</span>}</button></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** One part in, a wired project with working code out. */
function Starters() {
  const [own, setOwn] = useState<OwnPart[]>([]);
  const [picked, setPicked] = useState<Board | ''>('');
  useEffect(() => void core.ownParts().then(setOwn, () => {}), []);
  const boards = [...new Set(own.map((p) => boardIn(p.name)).filter((b): b is Board => !!b))];
  const board = picked || boards[0] || BOARD_LIST.find((b) => settings.value.parts.includes(`board-${b}`)) || 'uno';
  // Several parts can share a starter, such as two sizes of button. The list shows the person's own names.
  const mine = own.map((p) => ({ name: p.name, s: starterFor(p.name) })).filter((x): x is { name: string; s: Starter } => !!x.s);
  const list = own.length ? mine : STARTERS.map((s) => ({ name: s.name, s }));
  const start = async (name: string, s: Starter) => {
    const p = starterProject(s, board, name);
    await create(p.meta, p.wiring, p.files);
    tab.value = 'wiring';
  };
  return (
    <section class="starters">
      <h2>Code from a part</h2>
      <p>Pick a part. Voltwren makes a project with the wiring and code that works, and you change it from there.</p>
      <div class="row">
        <label>My board <select value={board} onChange={(e) => setPicked(e.currentTarget.value as Board)}>{BOARD_LIST.map((b) => <option key={b} value={b}>{boardName(b)}</option>)}</select></label>
        <button onClick={async () => {
          const got = await attempt('The parts were not opened', core.importParts);
          if (got) { setOwn(got); say(`${got.length} parts opened. ${got.filter((p) => starterFor(p.name)).length} of them have starter code.`); }
        }}>{own.length ? 'Open a newer Sparkbench parts file…' : 'Use my Sparkbench parts file…'}</button>
      </div>
      <ul class="list picks">
        {list.map((x, i) => <li key={i}><button class="open" onClick={() => void start(x.name, x.s)}><b>{x.name}</b><span>{x.s.does}</span></button></li>)}
      </ul>
      {own.length > mine.length && <small>{own.length - mine.length} things in your list have no starter code: tools, wires, boards, and parts Voltwren doesn't know yet.</small>}
    </section>
  );
}

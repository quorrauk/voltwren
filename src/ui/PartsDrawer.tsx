import { LESSONS } from '../content';
import type { Lesson } from '../content/types';
import { BOARD_LIST, samePins } from '../model/boards';
import { KINDS, kindOf } from '../model/parts';
import { boardName, change, openLesson, settings } from '../state';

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

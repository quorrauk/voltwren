import { useState } from 'preact/hooks';
import { READY, readyProject } from '../content/ready';
import { BOARD_LIST } from '../model/boards';
import { kindOf } from '../model/parts';
import type { Board } from '../model/types';
import { boardName, create, settings, tab } from '../state';

/** The board the person owns, or the one most people start with. */
export const myBoard = (): Board => BOARD_LIST.find((b) => settings.value.parts.includes(`board-${b}`)) ?? 'uno';
export const makeReady = async (id: string, board: Board) => {
  const p = readyProject(READY.find((r) => r.id === id)!, board);
  await create(p.meta, p.wiring, p.files);
  tab.value = 'bench';
};
export function ReadyMade() {
  const [board, setBoard] = useState<Board>(myBoard);
  return (
    <section>
      <div class="row"><h2>For any board</h2><label>My board <select value={board} onChange={(e) => setBoard(e.currentTarget.value as Board)}>{BOARD_LIST.map((b) => <option key={b} value={b}>{boardName(b)}</option>)}</select></label></div>
      <p>Pick one. It opens with the wiring and code done. Press Run to try it, then open Wire it up to build it.</p>
      <ul class="list picks">
        {READY.map((r) => <li key={r.id}><button class="open" onClick={() => void makeReady(r.id, board)}><b>{r.name}</b><span class="wide">{r.what}</span><span>{[...new Set(r.make(board).parts.map((x) => kindOf(x.kind).name.replace(/ \(.*/, '')))].join(', ')}</span></button></li>)}
      </ul>
    </section>
  );
}

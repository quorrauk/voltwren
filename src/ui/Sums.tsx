import { sumsFor } from '../model/sums';
import type { Part } from '../model/types';
import { partDoing, startValue } from '../sim/world';
import { bench, pins, project, running } from '../state';

/** The working behind one part, as lines you can check with a calculator. */
export function SumsCard({ x }: { x: Part }) {
  const board = project.value!.meta.board;
  const duty = running.value === 'running' ? partDoing(x, pins.value, board).bright : undefined;
  const s = sumsFor(x, board, { duty, value: bench.value[x.id] ?? startValue(x) });
  if (!s) return <p>There are no sums for this part yet.</p>;
  return (
    <div class="sums">
      <ol>{s.lines.map((l) => <li key={l.what}><span>{l.what}</span>{l.sum && <span class="sum">{l.sum} =</span>}<b>{l.answer}</b></li>)}</ol>
      <p class={`verdict ${s.verdict.level}`}>{s.verdict.text}</p>
      {s.note && <small>{s.note}</small>}
    </div>
  );
}
export const hasSums = (x: Part) => ['led', 'button', 'dial', 'temperature', 'strip', 'servo'].includes(x.kind);

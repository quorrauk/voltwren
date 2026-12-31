import { BOARDS } from '../model/boards';
import type { Diagram as Drawn } from '../model/diagram';
import type { Board } from '../model/types';
import { settings } from '../state';

/** The board, the parts and a numbered wire for each connection. With `pick`, each part is a button. */
export function Diagram({ d, board, picked, pick }: { d: Drawn; board: Board; picked?: string | null; pick?: (id: string) => void }) {
  return (
    <svg class={`diagram ${settings.value.wirePatterns ? 'patterns' : ''}`} viewBox={`0 0 ${d.width} ${d.height}`} width={d.width} role={pick ? 'group' : 'img'} aria-label="Wiring diagram. The same connections are listed below.">
      <rect x={d.board.x} y={d.board.y} width={d.board.w} height={d.board.h} rx="8" class={`pcb ${BOARDS[board].family}`} />
      <text class="board-name" x={d.board.x + d.board.w / 2} y={d.board.y + d.board.h / 2} text-anchor="middle">{BOARDS[board].short}</text>
      {d.wires.map((w) => <polyline key={`u${w.n}`} class="under" points={w.points.map((q) => q.join()).join(' ')} />)}
      {d.wires.map((w) => <polyline key={w.n} class={`wire ${w.colour} s${w.shade}`} points={w.points.map((q) => q.join()).join(' ')} />)}
      {d.pins.map((q, i) => <g key={i} class={q.used ? 'pin used' : 'pin'}><rect x={q.x - 4} y={q.y - 4} width="8" height="8" /><text x={q.side === 'left' ? q.x + 9 : q.x - 9} y={q.y + 4} text-anchor={q.side === 'left' ? 'start' : 'end'}>{q.id}</text></g>)}
      {d.boxes.map((b) => (
        <g key={b.part.id} class={`box ${picked === b.part.id ? 'picked' : ''}`} {...(pick ? {
          role: 'button', tabIndex: 0, 'aria-pressed': picked === b.part.id, 'aria-label': `Sums for ${b.part.name}`, onClick: () => pick(b.part.id),
          onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(b.part.id); } },
        } : {})}>
          <rect x={b.x + 1} y={b.y} width={b.w - 2} height={b.h} rx="6" />
          <text class="name" x={b.x + 12} y={b.y + 20}>{b.part.name.slice(0, 24)}</text>
          {b.rows.map((r) => <text key={r.y} x={b.side === 'left' ? b.x + b.w - 10 : b.x + 10} y={r.y + 4} text-anchor={b.side === 'left' ? 'end' : 'start'}>{r.label}</text>)}
        </g>
      ))}
      {d.wires.map((w) => {
        const [x, y] = w.points[0]!, dir = w.points[1]![0] > x ? 1 : -1;
        return <g key={`n${w.n}`} class="tag"><circle cx={x + dir * 12} cy={y} r="8" /><text x={x + dir * 12} y={y + 3.5} text-anchor="middle">{w.n}</text></g>;
      })}
    </svg>
  );
}

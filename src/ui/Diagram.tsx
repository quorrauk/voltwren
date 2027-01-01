import { BOARDS } from '../model/boards';
import type { Diagram as Drawn } from '../model/diagram';
import type { Board } from '../model/types';
import { pulseTime, type Flow } from '../model/flow';
import { settings } from '../state';

export interface Probes { red: string; black: string; touch: (point: string) => void }
/** The board, the parts and a numbered wire for each connection. With `pick`, each part is a button. With `probes`, each metal point is one. With `flow`, current moves along the wires. */
export function Diagram({ d, board, picked, pick, probes, flow }: { d: Drawn; board: Board; picked?: string | null; pick?: (id: string) => void; probes?: Probes; flow?: Record<string, Flow> }) {
  const spots = probes && [
    ...d.pins.map((q) => ({ at: `pin:${q.id}`, x: q.x, y: q.y, name: q.id })),
    ...d.boxes.flatMap((b) => b.rows.map((r, i) => ({ at: `part:${b.part.id}:${i}`, x: b.side === 'left' ? b.x + b.w : b.x, y: r.y, name: `${b.part.name}, ${r.label}` }))),
  ];
  return (
    <svg class={`diagram ${flow ? 'flowing' : settings.value.wirePatterns ? 'patterns' : ''}`} viewBox={`0 0 ${d.width} ${d.height}`} width={d.width} role={pick ? 'group' : 'img'} aria-label="Wiring diagram. The same connections are listed below.">
      <rect x={d.board.x} y={d.board.y} width={d.board.w} height={d.board.h} rx="8" class={`pcb ${BOARDS[board].family}`} />
      <text class="board-name" x={d.board.x + d.board.w / 2} y={d.board.y + d.board.h / 2} text-anchor="middle">{BOARDS[board].short}</text>
      {d.wires.map((w) => <polyline key={`u${w.n}`} class="under" points={w.points.map((q) => q.join()).join(' ')} />)}
      {d.wires.map((w) => <polyline key={w.n} class={`wire ${w.colour} s${w.shade}`} points={w.points.map((q) => q.join()).join(' ')} />)}
      {flow && d.wires.map((w) => {
        const f = flow[w.key];
        // The wire is drawn from the part to the board.
        const way = f && (f.back ? w.points : [...w.points].reverse());
        return f && way && <polyline key={`f${w.n}`} class="current" style={{ '--t': `${pulseTime(f.mA)}s`, '--w': `${Math.min(9, 4 + Math.log10(1 + f.mA) * 2)}px` }} points={way.map((q) => q.join()).join(' ')} />;
      })}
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
        return !probes && <g key={`n${w.n}`} class="tag"><circle cx={x + dir * 12} cy={y} r="8" /><text x={x + dir * 12} y={y + 3.5} text-anchor="middle">{w.n}</text></g>;
      })}
      {/* The lists beside the diagram do the same with a keyboard. */}
      {spots?.map((s, i) => <g key={`s${i}`} class="spot" onClick={() => probes!.touch(s.at)}><title>{s.name}</title><circle class="reach" cx={s.x} cy={s.y} r="10" /><circle class="metal" cx={s.x} cy={s.y} r="4.5" /></g>)}
      {probes && (['black', 'red'] as const).map((c) => {
        const s = spots!.find((q) => q.at === probes[c]);
        return s && <g key={c} class={`probe ${c}`} transform={`translate(${s.x} ${s.y})`}><path d={c === 'red' ? 'M0 0L-9 -26L-3 -28Z' : 'M0 0L9 -26L3 -28Z'} /><text x={c === 'red' ? -6 : 6} y="-31" text-anchor="middle">{c === 'red' ? '+' : '−'}</text></g>;
      })}
    </svg>
  );
}

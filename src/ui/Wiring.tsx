import { useState } from 'preact/hooks';
import { BOARDS } from '../model/boards';
import { BATTERIES, batteryHours, shoppingList } from '../model/checks';
import { layOut } from '../model/diagram';
import { KINDS, kindOf, LED_COLOURS, lightsOn, type Terminal } from '../model/parts';
import type { Board, Part } from '../model/types';
import { project, setWiring, settings, warnings } from '../state';

export function WiringPanel() {
  const p = project.value!;
  const parts = p.wiring.parts;
  const d = layOut(p.wiring, p.meta.board);
  const change = (id: string, f: (x: Part) => Part) => setWiring({ parts: parts.map((x) => (x.id === id ? f(x) : x)) });
  const add = (kind: string) => {
    const k = kindOf(kind);
    const n = parts.filter((x) => x.kind === kind).length;
    const base = k.name.replace(/ \(.*/, '');
    const i2c = BOARDS[p.meta.board].i2c;
    const pins: Record<string, string> = Object.fromEntries(k.terminals.map((t) => [t.key, t.needs === 'i2c' ? i2c[t.key as 'sda' | 'scl'] : '']));
    let options: Record<string, string> | undefined = kind === 'led' ? { colour: Object.keys(LED_COLOURS)[n % 6]! } : k.power === 'pick' ? { power: BOARDS[p.meta.board].volts === 5 ? '5' : '3.3' } : undefined;
    if (kind === 'strip') options = { lights: '8' };
    setWiring({ parts: [...parts, { id: `${kind}-${crypto.randomUUID().slice(0, 8)}`, kind, name: n ? `${base} ${n + 1}` : base, pins, ...(options ? { options } : {}) }] });
  };
  return (
    <>
      {warnings.value.length > 0 ? (
        <ul class="warnings" aria-label="Wiring checks" aria-live="polite">
          {warnings.value.map((w) => <li key={w.text} class={`warn ${w.level}`}><b>{w.level === 'danger' ? 'Danger' : w.level === 'fix' ? 'Fix' : 'Good to know'}</b> {w.text}</li>)}
        </ul>
      ) : parts.length > 0 && <p class="ok">No problems found. The pin list matches your code.</p>}

      <h2>Pin list</h2>
      <ul class="plain parts">
        {parts.map((x) => <PartRow key={x.id} x={x} board={p.meta.board} change={(f) => change(x.id, f)} remove={() => setWiring({ parts: parts.filter((y) => y.id !== x.id) })} />)}
      </ul>
      <label>Add a part <select value="" onChange={(e) => { if (e.currentTarget.value) add(e.currentTarget.value); e.currentTarget.value = ''; }}><option value="">Choose…</option>{KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.name}</option>)}</select></label>

      {parts.length > 0 && (
        <>
          <h2>Wiring diagram</h2>
          <div class="scrolls" tabIndex={0}>
            <svg class={`diagram ${settings.value.wirePatterns ? 'patterns' : ''}`} viewBox={`0 0 ${d.width} ${d.height}`} width={d.width} role="img" aria-label="Wiring diagram. The same connections are listed below.">
              <rect x={d.board.x} y={d.board.y} width={d.board.w} height={d.board.h} rx="8" class={`pcb ${BOARDS[p.meta.board].family}`} />
              <text class="board-name" x={d.board.x + d.board.w / 2} y={d.board.y + d.board.h / 2} text-anchor="middle">{BOARDS[p.meta.board].short}</text>
              {d.wires.map((w) => <polyline key={`u${w.n}`} class="under" points={w.points.map((q) => q.join()).join(' ')} />)}
              {d.wires.map((w) => <polyline key={w.n} class={`wire ${w.colour} s${w.shade}`} points={w.points.map((q) => q.join()).join(' ')} />)}
              {d.pins.map((q, i) => <g key={i} class={q.used ? 'pin used' : 'pin'}><rect x={q.x - 4} y={q.y - 4} width="8" height="8" /><text x={q.side === 'left' ? q.x + 9 : q.x - 9} y={q.y + 4} text-anchor={q.side === 'left' ? 'start' : 'end'}>{q.id}</text></g>)}
              {d.boxes.map((b) => (
                <g key={b.part.id} class="box">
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
          </div>
          <h2>Connect it up</h2>
          <p>Unplug the board first. Tick each wire as you go.</p>
          <ol class="connect">{d.wires.map((w) => (
            <li key={`${w.part}${w.from}`} value={w.n}><label class="tick"><input type="checkbox" /> {w.part}, {w.from}{w.via ? `, through a ${w.via} resistor,` : ''} to <b>{w.to}</b></label></li>
          ))}</ol>
        </>
      )}
      <Shopping />
      <Battery />
    </>
  );
}

function PartRow({ x, board, change, remove }: { x: Part; board: Board; change: (f: (x: Part) => Part) => void; remove: () => void }) {
  const k = kindOf(x.kind);
  const opt = (key: string, value: string) => change((y) => ({ ...y, options: { ...y.options, [key]: value } }));
  const fits = (t: Terminal) => BOARDS[board].pins.filter((q) => (t.needs === 'analog' ? q.analog : t.needs === 'out' ? q.output : true));
  return (
    <li>
      <input aria-label="Part name" value={x.name} maxLength={40} onInput={(e) => { const name = e.currentTarget.value; change((y) => ({ ...y, name })); }} />
      {k.terminals.map((t) => (
        <label key={t.key}>{t.label}<select value={x.pins[t.key] ?? ''} onChange={(e) => { const v = e.currentTarget.value; change((y) => ({ ...y, pins: { ...y.pins, [t.key]: v } })); }}><option value="">pick a pin</option>{fits(t).map((q) => <option key={q.id} value={q.id}>{q.id}</option>)}</select></label>
      ))}
      {x.kind === 'led' && <label>Colour<select value={x.options?.colour ?? 'red'} onChange={(e) => opt('colour', e.currentTarget.value)}>{Object.keys(LED_COLOURS).map((c) => <option key={c}>{c}</option>)}</select></label>}
      {x.kind === 'led' && <label class="tick"><input type="checkbox" checked={x.options?.resistor !== 'no'} onChange={(e) => opt('resistor', e.currentTarget.checked ? 'yes' : 'no')} /> has a resistor</label>}
      {x.kind === 'strip' && <label>Lights<input type="number" min={1} max={256} value={x.options?.lights ?? '8'} onChange={(e) => opt('lights', String(lightsOn({ ...x, options: { lights: e.currentTarget.value } })))} /></label>}
      {k.power === 'pick' && <label>Runs from<select value={x.options?.power ?? '5'} onChange={(e) => opt('power', e.currentTarget.value)}><option value="3.3">3.3 V</option><option value="5">5 V</option>{x.kind === 'other' && <option value="12">12 V</option>}</select></label>}
      <button onClick={remove} aria-label={`Remove ${x.name}`}>Remove</button>
      <small>{k.what}</small>
    </li>
  );
}

function Shopping() {
  const list = shoppingList(project.value!);
  const total = list.reduce((n, l) => n + l.each * l.count, 0);
  const money = (n: number) => `£${n.toFixed(2)}`;
  return (
    <details><summary>Parts to buy, about {money(total)}</summary>
      <table><thead><tr><th>Part</th><th>How many</th><th>About</th></tr></thead><tbody>{list.map((l) => <tr key={l.name}><td>{l.name}</td><td>{l.count}</td><td>{l.each ? money(l.each * l.count) : 'Look it up'}</td></tr>)}</tbody></table>
      <small>These are rough UK guesses, not live prices. Small parts often come in packs. A starter kit usually costs less than buying them one by one.</small>
    </details>
  );
}
function Battery() {
  const [id, setId] = useState('bank5');
  const [busy, setBusy] = useState(50);
  const b = BATTERIES.find((x) => x.id === id)!;
  const r = batteryHours(project.value!, b.mah, busy / 100);
  return (
    <details><summary>Battery life</summary>
      <label>Battery <select value={id} onChange={(e) => setId(e.currentTarget.value)}>{BATTERIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label class="slide"><span>Parts are on for</span><input type="range" min={0} max={100} step={10} value={busy} onInput={(e) => setBusy(Number(e.currentTarget.value))} /><output>{busy}% of the time</output></label>
      <p>About <b>{r.hours < 48 ? `${Math.round(r.hours)} hours` : `${Math.round(r.hours / 24)} days`}</b>, using roughly {r.milliamps} mA.</p>
      <small>{b.note} This is a rough guide from typical parts. Test with your own battery before you rely on it.</small>
    </details>
  );
}

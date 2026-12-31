import { useState } from 'preact/hooks';
import { BOARDS } from '../model/boards';
import { BATTERIES, batteryHours, shoppingList } from '../model/checks';
import { layOut } from '../model/diagram';
import { KINDS, kindOf, LED_COLOURS, lightsOn, type Terminal } from '../model/parts';
import type { Board, Part } from '../model/types';
import { ledOhms, ohmsText, RESISTORS } from '../model/sums';
import { pickedPart, project, setWiring, warnings } from '../state';
import { Diagram } from './Diagram';
import { SumsCard } from './Sums';

export function WiringPanel() {
  const p = project.value!;
  const parts = p.wiring.parts;
  const d = layOut(p.wiring, p.meta.board);
  const shown = parts.find((x) => x.id === pickedPart.value);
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
            <Diagram d={d} board={p.meta.board} picked={pickedPart.value} pick={(id) => (pickedPart.value = pickedPart.value === id ? null : id)} />
          </div>
          {shown ? <section class="sums-box" aria-live="polite"><h2>The sums for {shown.name}</h2><SumsCard x={shown} /></section> : <small>Click a part to see its volts, its mA and the working.</small>}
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
      {x.kind === 'led' && x.options?.resistor !== 'no' && <label>Resistor<select value={String(ledOhms(x))} onChange={(e) => opt('ohms', e.currentTarget.value)}>{[...new Set([...RESISTORS, ledOhms(x)])].sort((a, b) => a - b).map((r) => <option key={r} value={r}>{ohmsText(r)}</option>)}</select></label>}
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

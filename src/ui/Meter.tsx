import { useState } from 'preact/hooks';
import { layOut } from '../model/diagram';
import { compare, pointName, points, read } from '../model/meter';
import { bench, pins, project, running, strain } from '../state';
import { Diagram } from './Diagram';

/** A multimeter for the simulator. Touch two points, read the volts, then try the same on the real thing. */
export function Meter() {
  const p = project.value!;
  const [open, setOpen] = useState(false);
  const all = open ? points(p) : [];
  const [probes, setProbes] = useState({ red: p.wiring.parts[0]?.pins.signal ? `pin:${p.wiring.parts[0].pins.signal}` : 'pin:5V', black: 'pin:GND' });
  const [holding, setHolding] = useState<'red' | 'black'>('red');
  const [real, setReal] = useState('');
  // A point goes away with its part.
  const red = all.includes(probes.red) ? probes.red : 'pin:3V3', black = all.includes(probes.black) ? probes.black : 'pin:GND';
  const on = running.value === 'running';
  const r = open && on ? read(red, black, { project: p, pins: pins.value, bench: bench.value, burnt: (id) => strain.value.some((s) => s.part === id && s.level === 'burnt') }) : null;
  const mine = Number(real.replace(',', '.'));
  const verdict = r && r.volts !== null && real.trim() && Number.isFinite(mine) ? compare(mine, r.volts) : null;
  return (
    <details class="meter" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Multimeter</summary>
      {open && (
        <>
          <p>Pick a probe, then click a metal point in the picture. The screen shows the volts between the two probes.</p>
          <div class="leads">
            <output class="screen" aria-label="Multimeter reading">{!on ? 'OFF' : r!.volts === null ? '~~~~' : `${r!.volts.toFixed(2)} V`}</output>
            {(['red', 'black'] as const).map((c) => <label key={c}>{c === 'red' ? 'Red probe on' : 'Black probe on'}<select value={c === 'red' ? red : black} onChange={(e) => { const at = e.currentTarget.value; setProbes((q) => ({ ...q, [c]: at })); }}>{all.map((x) => <option key={x} value={x}>{pointName(x, p)}</option>)}</select></label>)}
          </div>
          <div aria-live="polite">{!on ? <p>Press Run to switch the board on.</p> : r!.lines.map((l) => <p key={l}>{l}</p>)}</div>
          <fieldset>
            <legend class="sr">Which probe the next click moves</legend>
            {(['red', 'black'] as const).map((c) => <label key={c} class="tick"><input type="radio" name="probe" checked={holding === c} onChange={() => setHolding(c)} /> Move the {c} probe</label>)}
          </fieldset>
          <div class="scrolls" tabIndex={0}><Diagram d={layOut(p.wiring, p.meta.board)} board={p.meta.board} probes={{ red, black, touch: (x) => setProbes((q) => ({ ...q, [holding]: x })) }} /></div>
          <h3>Try it with your real meter</h3>
          <ol>
            <li>Put the black lead in COM and the red lead in the socket marked V. Never use the 10A socket for this.</li>
            <li>Turn the dial to 20 in the DC volts part, marked V with a straight line over dashes.</li>
            <li>Touch the same two points on your circuit. Don't let a probe touch two pins at once.</li>
          </ol>
          <label>My meter says <input inputMode="decimal" size={7} value={real} onInput={(e) => setReal(e.currentTarget.value)} /> V</label>
          {real.trim() && !Number.isFinite(mine) && <p>Type just the number, such as 4.98.</p>}
          {verdict && <p class={verdict.ok ? 'ok' : 'bad'} role="status">{verdict.text}</p>}
        </>
      )}
    </details>
  );
}

import { BOARDS } from '../model/boards';
import { shoppingList } from '../model/checks';
import { layOut } from '../model/diagram';
import { kindOf } from '../model/parts';
import { ledMilliamps, ledOhms, ledVerdict, ohmsText } from '../model/sums';
import { project, printing, warnings } from '../state';
import { Diagram } from './Diagram';

/** What goes on paper: the code alone, or everything needed to build the project at a bench. */
export function Paper() {
  const p = project.value!;
  const code = Object.entries(p.files).map(([n, t]) => <section key={n}><h2>{n}</h2><ol>{t.trimEnd().split('\n').map((l, i) => <li key={i}><code>{l || ' '}</code></li>)}</ol></section>);
  if (printing.value === 'code') return <div class="paper"><h1>{p.meta.name}</h1>{code}</div>;
  const d = layOut(p.wiring, p.meta.board), parts = p.wiring.parts, leds = parts.filter((x) => x.kind === 'led');
  const watch = warnings.value.filter((w) => w.level !== 'care');
  return (
    <div class="paper sheet">
      <h1>{p.meta.name}</h1>
      <p>For the {BOARDS[p.meta.board].name}. {p.meta.lang === 'cpp' ? 'Arduino C++' : 'MicroPython'}. Printed {new Date().toLocaleDateString('en-GB', { dateStyle: 'long' })}.</p>
      {watch.length > 0 && <section class="watch"><h2>Fix these before you plug it in</h2><ul>{watch.map((w) => <li key={w.text}>{w.text}</li>)}</ul></section>}
      <div class="two">
        <section>
          <h2>Parts</h2>
          <ul class="boxes">{shoppingList(p).map((l) => <li key={l.name}>{l.count > 1 && `${l.count} × `}{l.name}</li>)}</ul>
        </section>
        <section>
          <h2>Wires</h2>
          <p>Unplug the board first.</p>
          <ol class="boxes">{d.wires.map((w) => <li key={w.n} value={w.n}>{w.part}, {w.from}{w.via && `, through ${w.via}`} to <b>{w.to}</b></li>)}</ol>
        </section>
      </div>
      {parts.length > 0 && <section><h2>Wiring</h2><Diagram d={d} board={p.meta.board} /></section>}
      {leds.length > 0 && (
        <section><h2>Sums</h2><table><thead><tr><th>Light</th><th>Resistor</th><th>Current</th><th>Is that all right?</th></tr></thead><tbody>
          {leds.map((x) => <tr key={x.id}><td>{x.name}</td><td>{ledOhms(x) ? ohmsText(ledOhms(x)) : 'none'}</td><td>{Math.round(ledMilliamps(x, p.meta.board))} mA</td><td>{ledVerdict(x, p.meta.board).text}</td></tr>)}
        </tbody></table></section>
      )}
      {p.meta.libs.length > 0 && <section><h2>Libraries</h2><p>{p.meta.libs.map((l) => l.replace('@', ' ')).join(', ')}</p></section>}
      {parts.some((x) => kindOf(x.kind).power === 'pick') && <p>Check the voltage printed on each module matches the wire list.</p>}
      {code}
    </div>
  );
}

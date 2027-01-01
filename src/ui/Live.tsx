// The moving parts of the bench: current in the wires, rewind, and the live twin.
import { useState } from 'preact/hooks';
import { addTwin, hasTwin, notCopied } from '../content/twin';
import { layOut } from '../model/diagram';
import { flows, mAText } from '../model/flow';
import { changes } from '../model/tape';
import { backToNow, bench, boardLine, edit, mirrored, pins, project, rewindTo, rewound, running, say, shown, strain, tape, tapeTick, tell, upload } from '../state';
import { Diagram } from './Diagram';

/** The wiring diagram with the current moving along it. */
export function Current() {
  const p = project.value!, [open, setOpen] = useState(true);
  if (!p.wiring.parts.length) return null;
  const on = running.value === 'running' || mirrored.value || rewound.value !== null;
  const now = on && open ? flows(p, { pins: pins.value, bench: bench.value, shown: shown.value, burnt: (id) => strain.value.some((s) => s.part === id && s.level === 'burnt') }) : {};
  const d = open ? layOut(p.wiring, p.meta.board) : null;
  // One line for each part: a part's wires all carry the same current.
  const lines = p.wiring.parts.map((x) => [x, Object.entries(now).find(([k]) => k.startsWith(`${x.id}:`))?.[1]] as const).filter(([, f]) => f);
  return (
    <details class="flow" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Current in the wires</summary>
      {d && (
        <>
          <p>{on ? 'The dots show current going from + to GND. Faster, fatter dots mean more of it.' : 'Press Run to see the current move.'}</p>
          <div class="scrolls" tabIndex={0}><Diagram d={d} board={p.meta.board} flow={now} /></div>
          {on && <ul class="amps" aria-label="Current through each part">{lines.length ? lines.map(([x, f]) => <li key={x.id}><span>{x.name}</span><b>{mAText(f!)}</b></li>) : <li>Nothing is flowing right now.</li>}</ul>}
          {on && <small>Wires that only carry a signal take almost nothing, so they have no dots. Numbers marked "about" are typical figures, not sums.</small>}
        </>
      )}
    </details>
  );
}

/** Goes back along the last minute of the simulator. */
export function Rewind() {
  void tapeTick.value;
  const p = project.value!, all = tape.frames, at = rewound.value;
  if (all.length < 2 || mirrored.value) return null;
  const i = at ?? all.length - 1, f = all[i]!, before = all[i - 1];
  const jump = (way: 1 | -1) => { const to = tape.change(at ?? all.length, way, p); if (to !== null) rewindTo(to); else if (way === 1) backToNow(); else say('Nothing changed before this.'); };
  const what = at !== null && before ? changes(p, before, f) : [];
  const ago = (all.at(-1)!.ms - f.ms) / 1000;
  return (
    <section class={`rewind ${at !== null ? 'past' : ''}`} aria-label="Rewind">
      <div class="row">
        <b>{at === null ? 'Rewind' : `${ago.toFixed(1)} seconds earlier`}</b>
        <button onClick={() => jump(-1)}>Change before</button>
        <button disabled={at === null} onClick={() => jump(1)}>Change after</button>
        {at !== null && <button class="go" onClick={backToNow}>{running.value === 'running' ? 'Back to now' : 'Back to the end'}</button>}
      </div>
      <input type="range" aria-label="Moment to look at" aria-valuetext={at === null ? 'now' : `${ago.toFixed(1)} seconds earlier`} min={0} max={all.length - 1} value={i} onInput={(e) => rewindTo(Number(e.currentTarget.value))} />
      {at !== null && <div aria-live="polite">{what.length ? <ul>{what.map((w) => <li key={w}>{w}</li>)}</ul> : <p>Nothing changed at this moment.</p>}{f.said && <small>The last thing it had printed: {f.said}</small>}</div>}
      {at !== null && running.value === 'running' && <small>The program carries on while you look back.</small>}
    </section>
  );
}

/** Shows the real board on the bench. */
export function Twin() {
  const p = project.value!;
  if (p.meta.lang !== 'cpp') return null;
  const ready = hasTwin(p.files), missing = notCopied(p);
  if (mirrored.value) return <p class="offer live" role="status"><b>Live twin.</b> The bench is showing your real board. Turn a knob or press a button on it.</p>;
  return (
    <details class="twin">
      <summary>Live twin: copy my real board</summary>
      <p>Turn a real knob or press a real button, and the one on this screen moves with it.</p>
      {!p.wiring.parts.length ? <p>Add your parts in the Wiring tab first.</p> : !ready ? (
        <button class="go" onClick={() => {
          const made = addTwin(p);
          if (!made) return void tell('Voltwren can\'t find where to put it', 'Your main.ino needs a plain setup() and loop().');
          edit({ files: made });
          say('Added. Now press Upload.');
        }}>Add it to my code</button>
      ) : (
        <>
          <p>It is in your code. Plug in your board and upload. The bench starts copying it by itself.</p>
          <div class="row"><button class="go" disabled={running.value !== 'no'} onClick={() => void upload()}>Upload</button>{boardLine.value && <span>Listening. Nothing heard from the twin yet.</span>}</div>
        </>
      )}
      {missing.length > 0 && <small>It can't copy {missing.join(', ')}. It copies LEDs, buttons, dials, and light and temperature sensors.</small>}
      <small>A long delay() in your loop makes the copy slow, because the board can't report while it waits.</small>
    </details>
  );
}

import { useEffect, useRef, useState } from 'preact/hooks';
import { addShow, ownStrip, showPin } from '../content/lightshow';
import { blankFiles } from '../content';
import { BOARDS } from '../model/boards';
import { lightsOn } from '../model/parts';
import { blankStep, lightsAt, MOST_LIGHTS, MOST_STEPS, moveAlong, newShow, OFF, openShow, PRESETS, resize, SHOW_FILE, showLength, type Show } from '../model/show';
import type { Shape } from '../model/props';
import { ask, create, edit, project, say, settings, tab } from '../state';
import { Prop } from './Prop';

const COLOURS: [string, string][] = [['red', 'ff0000'], ['orange', 'ff5000'], ['yellow', 'ffc800'], ['green', '00ff00'], ['sky blue', '00a0ff'], ['blue', '0000ff'], ['purple', 'a000ff'], ['pink', 'ff3c8c'], ['white', 'ffffff'], ['off', OFF]];

/** Paint a light show on a grid. Each row is a step in time, and each square is one light. */
export function LightsPanel() {
  const p = project.value!;
  const own = p.wiring.parts.find((x) => x.kind === 'strip');
  const [s, setS] = useState<Show>(() => openShow(p.files[SHOW_FILE[p.meta.lang]]) ?? newShow(Math.min(MOST_LIGHTS, own ? lightsOn(own) : 8), own?.pins.signal || showPin(p)));
  const [colour, setColour] = useState('ff0000');
  const [was, setWas] = useState<Show[]>([]);
  const [playing, setPlaying] = useState(false);
  const n = s.steps[0]!.lights.length;
  const [shape, setShape] = useState(own?.options?.shape);
  const painting = useRef(false);
  /** `small` changes, such as each square of one stroke, share one undo. */
  const change = (f: (s: Show) => Show, small = false) => { if (!small) setWas((w) => [...w.slice(-50), s]); setS(f); };
  const step = (i: number, f: (x: Show['steps'][number]) => Show['steps'][number], small = false) => change((q) => ({ ...q, steps: q.steps.map((x, k) => (k === i ? f(x) : x)) }), small);
  const paint = (i: number, k: number, small = false) => step(i, (x) => ({ ...x, lights: x.lights.map((c, j) => (j === k ? colour : c)) }), small);
  const insert = (i: number, x: Show['steps'][number]) => change((q) => ({ ...q, steps: [...q.steps.slice(0, i + 1), x, ...q.steps.slice(i + 1)] }));
  useEffect(() => {
    const up = () => (painting.current = false);
    addEventListener('pointerup', up);
    return () => removeEventListener('pointerup', up);
  }, []);
  const put = async () => {
    const made = addShow(p, s);
    if (!made) return void (await ask({ title: 'Voltwren can\'t find where to put it', body: p.meta.lang === 'cpp' ? 'Your main.ino needs a plain setup() and loop(). You can make a new project with the show instead.' : 'Your main.py needs a "while True:" loop. You can make a new project with the show instead.', yes: 'Close' }));
    if (ownStrip(p.files) && !(await ask({ title: 'Your code already runs a colour strip', body: 'The show brings its own code for the strip. If both use the same pin, they will fight over the lights. Take your own strip code out afterwards, or make a new project with the show.', yes: 'Add it anyway', no: 'Go back' }))) return;
    edit(made);
    tab.value = 'bench';
    say('The show is in your project. Press Run to see it on the bench.');
  };
  const fresh = async () => {
    const meta = { ...p.meta, name: `${p.meta.name.slice(0, 48)} light show`, libs: [], lesson: null };
    const files: Record<string, string> = p.meta.lang === 'cpp' ? { 'main.ino': 'void setup() {\n}\n\nvoid loop() {\n}\n' } : { 'main.py': 'while True:\n    pass\n' };
    const made = addShow({ slug: '', meta, wiring: { parts: [] }, files }, s)!;
    await create(made.meta, made.wiring, { ...blankFiles(p.meta.board, p.meta.lang), ...made.files });
  };
  const seconds = showLength(s) / 1000;
  return (
    <div class="lights">
      <h2>Light show</h2>
      <p>Each row is one step in time, and each square is one light. Pick a colour, then click or drag to paint. Voltwren writes the code.</p>
      <div class="row">
        <label>Lights<input type="number" min={1} max={MOST_LIGHTS} value={n} onChange={(e) => { const v = Math.max(1, Math.min(MOST_LIGHTS, Math.round(Number(e.currentTarget.value)) || n)); e.currentTarget.value = String(v); change((q) => resize(q, v)); }} /></label>
        <label>DIN pin<select value={s.pin} onChange={(e) => { const pin = e.currentTarget.value; change((q) => ({ ...q, pin })); }}>{BOARDS[p.meta.board].pins.filter((q) => q.output).map((q) => <option key={q.id}>{q.id}</option>)}</select></label>
        <label class="slide"><span>Brightness</span><input type="range" min={5} max={100} step={5} value={s.bright} onChange={(e) => { const bright = Number(e.currentTarget.value); change((q) => ({ ...q, bright })); }} /><output>{s.bright}%</output></label>
      </div>
      <small>At this brightness the strip can take up to about {Math.round((n * 60 * s.bright) / 100)} mA. {n * 60 * s.bright > 50_000 ? 'A USB socket gives about 500 mA, so turn it down or give the strip its own 5 V supply.' : 'A USB socket gives about 500 mA, so that fits.'}</small>
      <div class="row" role="group" aria-label="Start from">
        <span>Start from:</span>{PRESETS.map((x) => <button key={x.name} onClick={() => change((q) => ({ ...q, steps: x.make(n, colour === OFF ? 'ff0000' : colour) }))}>{x.name}</button>)}
      </div>
      <div class="row palette" role="group" aria-label="Paint with">
        {COLOURS.map(([name, c]) => <button key={c} class="swatch" style={{ '--c': `#${c}` }} aria-label={name} title={name} aria-pressed={colour === c} onClick={() => setColour(c)} />)}
        <label>Any colour<input type="color" value={`#${colour}`} onInput={(e) => setColour(e.currentTarget.value.slice(1).toLowerCase())} /></label>
        <button disabled={!was.length} onClick={() => { setS(was.at(-1)!); setWas((w) => w.slice(0, -1)); }}>Undo</button>
      </div>
      <div class="row">
        <button aria-pressed={playing} onClick={() => setPlaying(!playing)}>{playing ? 'Stop the preview' : 'Play a preview'}</button>
        <span>{s.steps.length} steps, {seconds.toFixed(1)} seconds, then it starts again</span>
      </div>
      <Preview s={s} playing={playing} shape={shape} pick={setShape} />
      <div class="scrolls" tabIndex={0}>
        <ol class="show-steps">
          {s.steps.map((x, i) => (
            <li key={i}>
              <div class="squares">
                {x.lights.map((c, k) => <button key={k} style={{ '--c': `#${c}` }} aria-label={`Step ${i + 1}, light ${k + 1}: ${COLOURS.find((q) => q[1] === c)?.[0] ?? `#${c}`}`}
                  onPointerDown={(e) => { e.preventDefault(); e.currentTarget.releasePointerCapture?.(e.pointerId); painting.current = true; paint(i, k); }}
                  onPointerEnter={() => painting.current && paint(i, k, true)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); paint(i, k); } }} />)}
              </div>
              <div class="tools">
                <label>ms<input type="number" min={10} max={60000} step={10} aria-label={`Step ${i + 1} lasts, in milliseconds`} value={x.ms} onChange={(e) => { const ms = Math.max(10, Math.min(60_000, Math.round(Number(e.currentTarget.value)) || x.ms)); e.currentTarget.value = String(ms); step(i, (q) => ({ ...q, ms })); }} /></label>
                <label class="tick"><input type="checkbox" checked={x.fade} onChange={(e) => { const fade = e.currentTarget.checked; step(i, (q) => ({ ...q, fade })); }} /> Fade in</label>
                <button onClick={() => step(i, (q) => ({ ...q, lights: Array<string>(n).fill(colour) }))}>Fill</button>
                <button disabled={s.steps.length >= MOST_STEPS} onClick={() => insert(i, { ...x })}>Copy</button>
                <button disabled={s.steps.length >= MOST_STEPS} title="Copies this step with every light moved one place" onClick={() => insert(i, { ...x, lights: moveAlong(x.lights, 1) })}>Copy, moved along</button>
                <button disabled={s.steps.length < 2} aria-label={`Remove step ${i + 1}`} onClick={() => change((q) => ({ ...q, steps: q.steps.filter((_, k) => k !== i) }))}>Remove</button>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div class="row">
        <button disabled={s.steps.length >= MOST_STEPS} onClick={() => insert(s.steps.length - 1, blankStep(n, s.steps.at(-1)!.ms))}>Add a step</button>
      </div>
      <div class="row">
        <button class="go" onClick={() => void put()}>{p.files[SHOW_FILE[p.meta.lang]] === undefined ? 'Put it in this project' : 'Update the show in this project'}</button>
        <button onClick={() => void fresh()}>Make a new project with it</button>
      </div>
      <p>Avoid flashing the whole strip more than 3 times a second. Fast flashing can cause a seizure in some people.</p>
    </div>
  );
}

function Preview({ s, playing, shape, pick }: { s: Show; playing: boolean; shape: string | undefined; pick: (x: Shape) => void }) {
  const [now, setNow] = useState<string[]>(s.steps[0]!.lights);
  useEffect(() => {
    let id = 0;
    const began = performance.now();
    const draw = () => {
      setNow(playing ? lightsAt(s, performance.now() - began) : s.steps[0]!.lights);
      if (playing) id = window.setTimeout(draw, settings.value.lessMotion ? 250 : 33);
    };
    draw();
    return () => clearTimeout(id);
  }, [s, playing]);
  const n = s.steps[0]!.lights.length;
  return (
    <Prop shape={shape} pick={pick} n={n} label="Preview of the strip" colours={(i) => { const c = parseInt(now[i] ?? OFF, 16); return [c >> 16, (c >> 8) & 255, c & 255]; }}>
      <div class="preview" role="img" aria-label="Preview of the strip">{s.steps[0]!.lights.map((_, i) => <i key={i} style={{ '--c': `#${now[i] ?? OFF}` }} />)}</div>
    </Prop>
  );
}

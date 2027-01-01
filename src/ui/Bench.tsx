import type { Signal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { BOARDS, pinNumber } from '../model/boards';
import { kindOf, LED_COLOURS, lightsOn, type Dial } from '../model/parts';
import type { Strain } from '../model/sums';
import type { Board, Part } from '../model/types';
import type { Pins, Shown } from '../sim/types';
import { ownLight, partDoing, startValue, type Bench as Values, type Doing } from '../sim/world';
import { bench, mirrored, rewound, shown, pins, project, running, setBench, strain, tab } from '../state';
import { Graph } from './Graph';
import { Current, Rewind, Twin } from './Live';
import { Meter } from './Meter';
import { StepPanel } from './Steps';
import { hasSums, SumsCard } from './Sums';

/** One simulated board and its parts. There are two of them while two boards talk. */
export interface Stage { board: () => Board; bench: Signal<Values>; pins: Signal<Pins>; shown: Signal<Shown>; strain: Signal<Strain[]>; on: () => boolean; set: (id: string, value: number) => void }
const MAIN: Stage = { board: () => project.value!.meta.board, bench, pins, shown, strain, on: () => running.value === 'running' || mirrored.value || rewound.value !== null, set: setBench };
const StageHere = createContext(MAIN);

/** The board and a card for each part. */
export function Cards({ stage = MAIN, parts }: { stage?: Stage; parts: Part[] }) {
  const id = stage.board(), board = BOARDS[id], own = ownLight(id, stage.pins.value);
  return (
    <StageHere.Provider value={stage}>
      <ul class="warnings" aria-label="What a real board would feel" aria-live="assertive">
        {stage.strain.value.map((s) => <li key={s.text} class={`warn ${s.level === 'burnt' ? 'danger' : 'fix'}`}><b>{s.level === 'burnt' ? 'Burnt out' : 'Too hot'}</b> {s.text}</li>)}
      </ul>
      <div class="bench">
        <div class="part-card board-card">
          <svg viewBox="0 0 80 64" aria-hidden="true"><rect x="6" y="8" width="68" height="48" rx="4" class={`pcb ${board.family}`} /><rect x="0" y="22" width="16" height="16" class="metal" /><rect x="30" y="26" width="26" height="14" class="chip" /><circle cx="64" cy="18" r="4" class="own-led" style={{ '--on': own }} /></svg>
          <div><b>{board.name}</b><span>Its own light: {own > 0.02 ? 'on' : 'off'}</span></div>
        </div>
        {parts.map((x) => <PartCard key={x.id} x={x} />)}
      </div>
    </StageHere.Provider>
  );
}

export function Bench() {
  const p = project.value!;
  const parts = p.wiring.parts;
  const [sound, setSound] = useState(false);
  const hz = Math.max(0, ...parts.map((x) => partDoing(x, pins.value, p.meta.board).hz ?? 0));
  useSound(sound && running.value === 'running' ? hz : 0);
  return (
    <>
      <StepPanel />
      {mirrored.value && <Twin />}
      <Rewind />
      <Cards parts={parts} />
      <div class="row">
        <button onClick={() => (tab.value = 'wiring')}>{parts.length ? 'Change parts' : 'Add parts'}</button>
        {parts.some((x) => x.kind === 'buzzer') && <label class="tick"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.currentTarget.checked)} /> Play the buzzer's sound</label>}
      </div>
      <Current />
      <Meter />
      {!mirrored.value && <Twin />}
      <Graph />
    </>
  );
}

const isBurnt = (x: Part, g: Stage) => g.strain.value.some((s) => s.part === x.id && s.level === 'burnt');
function PartCard({ x }: { x: Part }) {
  const g = useContext(StageHere), burnt = isBurnt(x, g);
  const doing: Doing = burnt ? { bright: 0 } : partDoing(x, g.pins.value, g.board());
  const k = kindOf(x.kind);
  const v = g.bench.value[x.id] ?? startValue(x);
  const on = g.on();
  const press = (down: boolean) => g.set(x.id, down ? 1 : 0);
  const pin = Object.values(x.pins).filter(Boolean).join(', ');
  return (
    <div class="part-card">
      <Drawing x={x} v={v} doing={doing} />
      <div>
        <b>{x.name}</b><span class="pin">{pin ? `Pin ${pin}` : 'No pin chosen'}</span>
        {x.kind === 'led' && <span>{burnt ? 'Burnt out. Fix the resistor in Wiring, then press Run for a new one.' : (doing.bright ?? 0) < 0.02 ? 'Off' : doing.bright! > 0.98 ? 'On' : `${Math.round(doing.bright! * 100)}% bright`}</span>}
        {x.kind === 'buzzer' && <span>{doing.hz ? `${doing.hz} waves a second` : 'Quiet'}</span>}
        {x.kind === 'servo' && <span>{doing.angle === null || doing.angle === undefined ? 'Not told where to go yet' : `${doing.angle} degrees`}</span>}
        {x.kind === 'other' && <span>Not simulated</span>}
        {x.kind === 'strip' && <span>{stripWords(x, g)}</span>}
        {k.input === 'press' ? (
          <button class="press" aria-pressed={v === 1} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(true); }} onPointerUp={() => press(false)} onPointerCancel={() => press(false)}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press(true); }} onKeyUp={() => press(false)} onBlur={() => v === 1 && press(false)}>Hold to press</button>
        ) : k.input && (
          [{ ...k.input, key: '' }, ...(k.more ?? [])].map((d) => <Slide key={d.key} d={d} id={d.key ? `${x.id}/${d.key}` : x.id} />)
        )}
        {g === MAIN && hasSums(x) && <details><summary>Show the sums</summary><SumsCard x={x} /></details>}
        {!on && (x.kind === 'display' || x.kind === 'oled') && <span>Press Run to see it work</span>}
      </div>
    </div>
  );
}

function Slide({ d, id }: { d: Dial; id: string }) {
  const g = useContext(StageHere);
  const v = g.bench.value[id] ?? d.start;
  return <label class="slide"><span>{d.label}</span><input type="range" min={d.min} max={d.max} step={d.step} value={v} onInput={(e) => g.set(id, Number(e.currentTarget.value))} /><output>{v}{/^[%°]/.test(d.unit) && d.unit !== '°C' ? d.unit : ` ${d.unit}`}</output></label>;
}

const coloursOf = (x: Part, g: Stage) => g.shown.value.strips[pinNumber(g.board(), x.pins.signal ?? '')];
function stripWords(x: Part, g: Stage) {
  const c = coloursOf(x, g), all = lightsOn(x);
  let on = 0;
  for (let i = 0; c && i < all; i++) if (c[i * 3]! + c[i * 3 + 1]! + c[i * 3 + 2]!) on++;
  return on ? `${on} of ${all} lights on` : 'All lights off';
}
/** A picture drawn dot by dot. */
function Dots({ class: name, w, h, label, draw, of }: { class: string; w: number; h: number; label: string; draw: (c: CanvasRenderingContext2D) => void; of: unknown }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.clearRect(0, 0, w, h);
    draw(c);
  }, [of, w, h]);
  return <canvas ref={ref} class={name} width={w} height={h} role="img" aria-label={label} />;
}

function Drawing({ x, v, doing }: { x: Part; v: number; doing: Doing }) {
  const g = useContext(StageHere), burnt = isBurnt(x, g), running = g.on();
  const c = LED_COLOURS[x.options?.colour ?? 'red'];
  switch (x.kind) {
    case 'led':
      return <svg viewBox="0 0 64 64" class={burnt ? 'led burnt' : 'led'} style={{ '--c': burnt ? '#4a4440' : c, '--on': doing.bright ?? 0 }} aria-hidden="true"><path class="leg" d="M26 42v18M38 42v14" /><circle class="glow" cx="32" cy="26" r="26" /><path class="bulb" d="M18 40V26a14 14 0 0128 0v14z" /><rect class="rim" x="15" y="38" width="34" height="5" rx="1" />{burnt && <path class="smoke" d="M26 10c-5-6 5-8 0-14M36 10c-5-6 5-8 0-14" />}</svg>;
    case 'button':
      return <svg viewBox="0 0 64 64" aria-hidden="true"><path class="leg" d="M12 14H4M12 50H4M52 14h8M52 50h8" /><rect class="chip" x="10" y="10" width="44" height="44" rx="4" /><circle class="cap" cx="32" cy="32" r={v ? 13 : 16} /></svg>;
    case 'dial':
      return <svg viewBox="0 0 64 64" aria-hidden="true"><circle class="metal" cx="32" cy="32" r="26" /><circle class="cap" cx="32" cy="32" r="19" /><path class="hand" d="M32 32V14" style={{ transform: `rotate(${v * 2.7 - 135}deg)` }} /></svg>;
    case 'light':
      return <svg viewBox="0 0 64 64" aria-hidden="true"><path class="leg" d="M24 46v16M40 46v16" /><circle cx="32" cy="28" r="22" fill="#f0c75e" fill-opacity={0.15 + v / 120} stroke="#8a6a1c" stroke-width="2" /><path d="M20 18h22v7H22v7h20v7H20" fill="none" stroke="#9a3d12" stroke-width="2.5" /></svg>;
    case 'temperature':
      return <svg viewBox="0 0 64 64" aria-hidden="true"><path class="leg" d="M24 40v22M32 40v22M40 40v22" /><path class="chip" d="M14 42V26a18 18 0 0136 0v16z" /></svg>;
    case 'distance':
      return <svg viewBox="0 0 64 64" aria-hidden="true"><rect x="2" y="16" width="60" height="30" rx="2" fill="#1c5f96" /><circle class="metal" cx="17" cy="31" r="11" /><circle class="metal" cx="47" cy="31" r="11" /><path class="leg" d="M26 46v12M30 46v12M34 46v12M38 46v12" /></svg>;
    case 'buzzer':
      return <svg viewBox="0 0 64 64" class={doing.hz ? 'buzzing' : ''} aria-hidden="true"><circle class="chip" cx="32" cy="32" r="22" /><circle cx="32" cy="32" r="4" class="metal" />{!!doing.hz && <path class="waves" d="M58 20a24 24 0 010 24M6 20a24 24 0 000 24" />}</svg>;
    case 'servo':
      return <svg viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="26" width="48" height="30" rx="3" fill="#2b62ae" /><g class="arm" style={{ transform: `rotate(${90 - (doing.angle ?? 90)}deg)` }}><rect x="28" y="4" width="8" height="32" rx="4" fill="#f3f3f0" stroke="#7a858a" /></g><circle class="metal" cx="32" cy="32" r="6" /></svg>;
    case 'display': {
      const d = running ? g.shown.value.display : null;
      return <pre class="lcd" role="img" aria-label={d ? `The display shows: ${d[0].trim()}. ${d[1].trim()}` : 'The display is off'}>{d ? `${d[0]}\n${d[1]}` : `${' '.repeat(16)}\n${' '.repeat(16)}`}</pre>;
    }
    case 'oled': {
      const d = running ? g.shown.value.oled : null;
      return <Dots class="oled" w={128} h={64} of={d} label={d ? 'The screen is on' : 'The screen is off'} draw={(c) => {
        if (!d) return;
        const img = c.createImageData(128, 64);
        d.forEach((on, i) => { if (on) img.data.set([190, 225, 255, 255], i * 4); });
        c.putImageData(img, 0, 0);
      }} />;
    }
    case 'strip': {
      const n = lightsOn(x), across = Math.min(n, 16), S = 24, d = running ? coloursOf(x, g) : undefined;
      return <Dots class="strip-lights" w={across * S} h={Math.ceil(n / across) * S} of={d} label={stripWords(x, g)} draw={(c) => {
        for (let i = 0; i < n; i++) {
          const cx = (i % across) * S + S / 2, cy = Math.floor(i / across) * S + S / 2;
          const rgb = [0, 1, 2].map((k) => (d ? d[i * 3 + k]! : 0));
          // Eyes notice dim light more than a screen shows it, so lift the dark end.
          const seen = rgb.map((v) => Math.round(255 * (v / 255) ** 0.45));
          c.fillStyle = '#2a2f33';
          c.fillRect(cx - 10, cy - 10, 20, 20);
          c.fillStyle = rgb.some(Boolean) ? `rgb(${seen.join()})` : '#565e63';
          c.beginPath();
          c.arc(cx, cy, 8, 0, 7);
          c.fill();
        }
      }} />;
    }
    case 'motion': {
      const side = g.bench.value[`${x.id}/side`] ?? 0;
      return <svg viewBox="0 0 64 64" aria-hidden="true"><g class="arm" style={{ transform: `rotate(${side}deg) scaleY(${Math.max(0.15, Math.cos((v * Math.PI) / 180))})` }}><rect x="10" y="16" width="44" height="32" rx="3" fill="#2b62ae" /><rect class="chip" x="24" y="24" width="16" height="16" rx="1" /><path class="leg" d="M14 20h36" stroke-dasharray="3 3" /></g></svg>;
    }
    default:
      return <svg viewBox="0 0 64 64" aria-hidden="true"><rect class="metal" x="12" y="12" width="40" height="40" rx="4" /></svg>;
  }
}

/** Plays the buzzer's note quietly, as a square wave like the real thing. */
function useSound(hz: number) {
  const ref = useRef<{ ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null>(null);
  useEffect(() => {
    if (hz && !ref.current) {
      const ctx = new AudioContext(), osc = new OscillatorNode(ctx, { type: 'square' }), gain = new GainNode(ctx, { gain: 0 });
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      ref.current = { ctx, osc, gain };
    }
    const s = ref.current;
    if (!s) return;
    if (hz) s.osc.frequency.value = Math.min(hz, 12_000);
    s.gain.gain.setTargetAtTime(hz ? 0.04 : 0, s.ctx.currentTime, 0.005);
  }, [hz]);
  useEffect(() => () => void ref.current?.ctx.close(), []);
}

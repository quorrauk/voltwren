import { useEffect, useRef, useState } from 'preact/hooks';
import { kindOf, LED_COLOURS } from '../model/parts';
import type { Part } from '../model/types';
import { partDoing, startValue, type Doing } from '../sim/world';
import { bench, display, pins, project, running, setBench, tab } from '../state';
import { Graph } from './Graph';

export function Bench() {
  const p = project.value!;
  const parts = p.wiring.parts;
  const [sound, setSound] = useState(false);
  const hz = Math.max(0, ...parts.map((x) => partDoing(x, pins.value, p.meta.board).hz ?? 0));
  useSound(sound && running.value === 'running' ? hz : 0);
  const inbuilt = p.meta.board === 'uno' ? 13 : 2;
  const own = pins.value[inbuilt]?.duty ?? 0;
  return (
    <>
      <div class="bench">
        <div class="part-card board-card">
          <svg viewBox="0 0 80 64" aria-hidden="true"><rect x="6" y="8" width="68" height="48" rx="4" class={`pcb ${p.meta.board}`} /><rect x="0" y="22" width="16" height="16" class="metal" /><rect x="30" y="26" width="26" height="14" class="chip" /><circle cx="64" cy="18" r="4" class="own-led" style={{ '--on': own }} /></svg>
          <div><b>{p.meta.board === 'uno' ? 'Arduino Uno' : 'ESP32'}</b><span>Its own light: {own > 0.02 ? 'on' : 'off'}</span></div>
        </div>
        {parts.map((x) => <PartCard key={x.id} x={x} doing={partDoing(x, pins.value, p.meta.board)} />)}
      </div>
      <div class="row">
        <button onClick={() => (tab.value = 'wiring')}>{parts.length ? 'Change parts' : 'Add parts'}</button>
        {parts.some((x) => x.kind === 'buzzer') && <label class="tick"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.currentTarget.checked)} /> Play the buzzer's sound</label>}
      </div>
      <Graph />
    </>
  );
}

function PartCard({ x, doing }: { x: Part; doing: Doing }) {
  const k = kindOf(x.kind);
  const v = bench.value[x.id] ?? startValue(x);
  const on = running.value === 'running';
  const press = (down: boolean) => setBench(x.id, down ? 1 : 0);
  const pin = Object.values(x.pins).filter(Boolean).join(', ');
  return (
    <div class="part-card">
      <Drawing x={x} v={v} doing={doing} />
      <div>
        <b>{x.name}</b><span class="pin">{pin ? `Pin ${pin}` : 'No pin chosen'}</span>
        {x.kind === 'led' && <span>{(doing.bright ?? 0) < 0.02 ? 'Off' : doing.bright! > 0.98 ? 'On' : `${Math.round(doing.bright! * 100)}% bright`}</span>}
        {x.kind === 'buzzer' && <span>{doing.hz ? `${doing.hz} waves a second` : 'Quiet'}</span>}
        {x.kind === 'servo' && <span>{doing.angle === null || doing.angle === undefined ? 'Not told where to go yet' : `${doing.angle} degrees`}</span>}
        {x.kind === 'other' && <span>Not simulated</span>}
        {k.input === 'press' ? (
          <button class="press" aria-pressed={v === 1} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(true); }} onPointerUp={() => press(false)} onPointerCancel={() => press(false)}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press(true); }} onKeyUp={() => press(false)} onBlur={() => v === 1 && press(false)}>Hold to press</button>
        ) : k.input && (
          <label class="slide"><span>{k.input.label}</span><input type="range" min={k.input.min} max={k.input.max} step={k.input.step} value={v} onInput={(e) => setBench(x.id, Number(e.currentTarget.value))} /><output>{v}{k.input.unit === '%' ? '%' : ` ${k.input.unit}`}</output></label>
        )}
        {!on && x.kind === 'display' && <span>Press Run to see it work</span>}
      </div>
    </div>
  );
}

function Drawing({ x, v, doing }: { x: Part; v: number; doing: Doing }) {
  const c = LED_COLOURS[x.options?.colour ?? 'red'];
  switch (x.kind) {
    case 'led':
      return <svg viewBox="0 0 64 64" class="led" style={{ '--c': c, '--on': doing.bright ?? 0 }} aria-hidden="true"><path class="leg" d="M26 42v18M38 42v14" /><circle class="glow" cx="32" cy="26" r="26" /><path class="bulb" d="M18 40V26a14 14 0 0128 0v14z" /><rect class="rim" x="15" y="38" width="34" height="5" rx="1" /></svg>;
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
      const d = running.value === 'running' ? display.value : null;
      return <pre class="lcd" role="img" aria-label={d ? `The display shows: ${d[0].trim()}. ${d[1].trim()}` : 'The display is off'}>{d ? `${d[0]}\n${d[1]}` : `${' '.repeat(16)}\n${' '.repeat(16)}`}</pre>;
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

import { useMemo, useState } from 'preact/hooks';
import { BOARDS } from '../model/boards';
import { plan, type End, type Item, type Plan, type Row } from '../model/breadboard';
import { LED_COLOURS } from '../model/parts';
import type { Board } from '../model/types';
import { diagnose, project, running, settings, tab, upload, warnings } from '../state';

const PITCH = 13, PIN = 17, BOARD_X = 46, BOARD_W = 92;
const ROWS: Row[] = ['-', '+', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', '='];
/** Where each row sits below the top of the breadboard. */
const rowY = (r: Row) => 14 + ROWS.indexOf(r) * PITCH + (r >= 'a' ? 10 : 0) + (r >= 'f' && r <= 'j' ? 12 : 0) + (r === '=' ? 42 : 0);
const COLOUR: Record<string, string> = { black: '#1d2326', red: '#d0281c', blue: '#0072b2', green: '#009e73', yellow: '#d9a400', white: '#f4f4f0', orange: '#e07800', purple: '#9b4f96' };

/** Places everything on the page, in the picture's own units. */
function spots(p: Plan, board: Board) {
  const b = BOARDS[board], top = p.loose.length ? 96 : 16, bx = BOARD_X + BOARD_W + 92;
  const boardH = Math.max(b.left.length, b.right.length) * PIN + 16;
  const boxes: { id: string; x: number; w: number }[] = [];
  let x = bx;
  for (const l of p.loose) { const w = Math.max(l.legs.length * 48, l.part.name.length * 7 + 12); boxes.push({ id: l.part.id, x, w }); x += w + 12; }
  const width = Math.max(bx + (p.cols + 1) * PITCH + 20, x + 8);
  const at = (e: End): [number, number, 'left' | 'right' | 'down' | 'hole'] => {
    if ('pin' in e) {
      // GND and 5V can be on both sides. The right side is nearer the breadboard.
      const right = b.right.indexOf(e.pin), left = b.left.indexOf(e.pin);
      return right >= 0 ? [BOARD_X + BOARD_W - 4, top + 16 + right * PIN, 'right'] : [BOARD_X + 4, top + 16 + left * PIN, 'left'];
    }
    if ('part' in e) { const i = boxes.findIndex((q) => q.id === e.part), q = boxes[i]!, n = p.loose[i]!.legs.length; return [q.x + ((e.leg + 0.5) * q.w) / n, 56, 'down']; }
    return [bx + e.col * PITCH, top + rowY(e.row), 'hole'];
  };
  return { at, top, bx, boxes, boardH, width, height: top + Math.max(boardH, rowY('=') + 20) + 8 };
}
function path(a: ReturnType<ReturnType<typeof spots>['at']>, b: typeof a, top: number, lane: number): string {
  const [x1, y1, k] = a, [x2, y2] = b;
  // A pin on the far side of the board goes round over the top, as a real wire would.
  if (k === 'left') { const x = x1 - 10 - (lane % 5) * 6, y = top - 4 - (lane % 3) * 3; return `M${x1} ${y1}H${x}V${y}H${BOARD_X + BOARD_W + 14}C${BOARD_X + BOARD_W + 60} ${y} ${x2 - 30} ${y2 - 20} ${x2} ${y2}`; }
  if (k === 'right') return `M${x1} ${y1}C${x1 + 50} ${y1} ${x2 - 40} ${y2 - 30} ${x2} ${y2}`;
  if (k === 'down') return `M${x1} ${y1}C${x1} ${y1 + 26} ${x2} ${y2 - 30} ${x2} ${y2}`;
  return `M${x1} ${y1}C${x1 + 4} ${y1 - 16} ${x2 + 4} ${y2 + 16} ${x2} ${y2}`;
}

function Thing({ i, s, lane, now }: { i: Item; s: ReturnType<typeof spots>; lane: number; now: boolean }) {
  const mine = now ? 'thing now' : 'thing';
  if (i.t === 'part') {
    const q = s.boxes.find((x) => x.id === i.part.id);
    if (q) {
      return <g class={mine}><rect class="module" x={q.x} y={8} width={q.w} height={50} rx="5" /><text class="name" x={q.x + q.w / 2} y={24} text-anchor="middle">{i.part.name}</text>
        {(loose(i.part.id) ?? []).map((l, n, all) => <g key={l}><text class="tiny" x={q.x + ((n + 0.5) * q.w) / all.length} y={46} text-anchor="middle">{l.replace(/ \(.*/, '').slice(0, 9)}</text><circle class="metal" cx={q.x + ((n + 0.5) * q.w) / all.length} cy={56} r="3" /></g>)}</g>;
    }
    const at = i.legs.map(s.at), x0 = Math.min(...at.map((a) => a[0])), x1 = Math.max(...at.map((a) => a[0])), y0 = Math.min(...at.map((a) => a[1])), y1 = Math.max(...at.map((a) => a[1])), x = (x0 + x1) / 2;
    const legs = at.map((a, n) => <circle key={n} class="metal" cx={a[0]} cy={a[1]} r="3" />);
    if (i.part.kind === 'led') return <g class={mine}><path class="leg" d={`M${x0} ${y0}V${y0 - 12}M${x1} ${y0}V${y0 - 8}`} /><circle cx={x} cy={y0 - 20} r="11" fill={LED_COLOURS[i.part.options?.colour ?? 'red']} stroke="#0006" />{legs}</g>;
    if (i.part.kind === 'button') return <g class={mine}><rect class="chip" x={x0 - 3} y={y0 - 2} width={x1 - x0 + 6} height={y1 - y0 + 4} rx="3" /><circle class="cap" cx={x} cy={(y0 + y1) / 2} r="8" />{legs}</g>;
    if (i.part.kind === 'dial' || i.part.kind === 'buzzer') return <g class={mine}><circle class={i.part.kind === 'dial' ? 'metal' : 'chip'} cx={x} cy={y0 - 20} r={Math.max(17, (x1 - x0) / 2)} />{i.part.kind === 'dial' && <circle class="cap" cx={x} cy={y0 - 20} r="9" />}{legs}</g>;
    if (i.part.kind === 'light') return <g class={mine}><path class="leg" d={`M${x0} ${y0}V${y0 - 14}M${x1} ${y0}V${y0 - 14}`} /><circle cx={x} cy={y0 - 18} r="13" fill="#e0b84f" stroke="#8a6a1c" /><path d={`M${x - 8} ${y0 - 22}h14v5h-14v5h14`} fill="none" stroke="#9a3d12" stroke-width="2" />{legs}</g>;
    return <g class={mine}><path class="chip" d={`M${x0 - 6} ${y0 - 6}v-10a${(x1 - x0) / 2 + 6} 14 0 0 1 ${x1 - x0 + 12} 0v10z`} />{legs}</g>;
  }
  const a = s.at(i.from), b = s.at(i.to);
  if (i.t === 'resistor') return <g class={mine}><path class="leg" d={`M${a[0]} ${a[1]}H${b[0]}`} /><rect x={(a[0] + b[0]) / 2 - 15} y={a[1] - 5} width="30" height="10" rx="4" fill="#dcc08c" stroke="#8a6a3a" /><path d={`M${(a[0] + b[0]) / 2 - 8} ${a[1] - 5}v10m6 -10v10m6 -10v10`} stroke="#8a3a12" stroke-width="2" /><circle class="metal" cx={a[0]} cy={a[1]} r="3" /><circle class="metal" cx={b[0]} cy={b[1]} r="3" /></g>;
  const d = path(a, b, s.top, lane);
  return <g class={mine}><path class="edge" d={d} /><path class="jumper" d={d} stroke={COLOUR[i.colour]} />{now && [a, b].map((e, n) => <circle key={n} class="ring" cx={e[0]} cy={e[1]} r="8" />)}</g>;
}
let looseNow: Plan['loose'] = [];
const loose = (id: string) => looseNow.find((l) => l.part.id === id)?.legs;

/** The breadboard, with the first `upTo` steps built. */
function Picture({ p, board, upTo }: { p: Plan; board: Board; upTo: number }) {
  const s = useMemo(() => spots(p, board), [p, board]), b = BOARDS[board];
  looseNow = p.loose;
  const cols = Array.from({ length: p.cols }, (_, i) => i + 1), x0 = s.bx + PITCH - 9, w = p.cols * PITCH + 6;
  const dots = useMemo(() => cols.flatMap((c) => ROWS.map((r) => `M${s.bx + c * PITCH - 1.6} ${s.top + rowY(r) - 1.6}h3.2v3.2h-3.2z`)).join(''), [s]);
  const shown = p.steps.slice(0, upTo), last = shown.at(-1);
  // The step in hand goes on top.
  return (
    <svg class="breadboard" viewBox={`0 0 ${s.width} ${s.height}`} width={Math.round(s.width * 1.15)} role="img" aria-label={last ? `The breadboard so far. This step: ${last.say}` : 'An empty breadboard'}>
      <rect class={`pcb ${b.family}`} x={BOARD_X} y={s.top} width={BOARD_W} height={s.boardH} rx="6" />
      <text class="board-name" x={BOARD_X + BOARD_W / 2} y={s.top + s.boardH / 2} text-anchor="middle">{b.short}</text>
      {(['left', 'right'] as const).flatMap((side) => b[side].map((id, i) => <g key={side + i}><rect class="pad" x={side === 'left' ? BOARD_X + 1 : BOARD_X + BOARD_W - 7} y={s.top + 13 + i * PIN} width="6" height="6" /><text class="pin-name" x={side === 'left' ? BOARD_X + 11 : BOARD_X + BOARD_W - 11} y={s.top + 20 + i * PIN} text-anchor={side === 'left' ? 'start' : 'end'}>{id}</text></g>))}
      <rect class="plastic" x={x0} y={s.top} width={w} height={rowY('=') + 14} rx="5" />
      <path class="blue-rail" d={`M${x0 + 4} ${s.top + 6}h${w - 8}`} /><path class="red-rail" d={`M${x0 + 4} ${s.top + rowY('+') + 8}h${w - 8}M${x0 + 4} ${s.top + rowY('=') + 8}h${w - 8}`} />
      <rect class="gap" x={x0} y={s.top + rowY('e') + 8} width={w} height="9" />
      <path class="holes" d={dots} />
      {cols.filter((c) => c === 1 || c % 5 === 0).map((c) => <text key={c} class="tiny" x={s.bx + c * PITCH} y={s.top + rowY('j') + 15} text-anchor="middle">{c}</text>)}
      {ROWS.map((r) => <text key={r} class="tiny" x={x0 - 6} y={s.top + rowY(r) + 3} text-anchor="middle">{r === '-' ? '−' : r === '=' ? '+' : r}</text>)}
      {shown.map((x, i) => i < upTo - 1 && <Thing key={i} i={x.item} s={s} lane={i} now={false} />)}
      {last && <Thing key="now" i={last.item} s={s} lane={upTo - 1} now />}
    </svg>
  );
}

const KEY = 'voltwren-along-';
const recall = (slug: string, sign: string) => { try { const [was, n] = JSON.parse(localStorage.getItem(KEY + slug) ?? '[]'); return was === sign ? Number(n) || 0 : 0; } catch { return 0; } };

/** Builds the real circuit with the person, one leg or wire at a time. */
export function AlongPanel() {
  const p = project.value!, { board } = p.meta;
  const made = useMemo(() => plan(p.wiring, board), [p.wiring, board]);
  // A change to the wiring starts again, because the holes may have moved.
  const sign = useMemo(() => JSON.stringify([board, made.steps.map((s) => s.say)]).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7).toString(), [made]);
  const [at, setAt] = useState(() => recall(p.slug, sign));
  const [was, setWas] = useState(sign);
  if (was !== sign) { setWas(sign); setAt(0); }
  const go = (n: number) => { setAt(n); try { localStorage.setItem(KEY + p.slug, JSON.stringify([sign, n])); } catch { /* it only loses the place */ } };
  const all = made.steps, n = Math.min(at, all.length), step = all[n], danger = warnings.value.filter((w) => w.level === 'danger');
  if (!all.length) return <><h2>Wire it up</h2><p>{made.left.length ? 'Choose a pin for each part first.' : 'Add the parts you want to use first.'}</p><button class="go" onClick={() => (tab.value = 'wiring')}>Open Wiring</button></>;
  return (
    <div class="along">
      <h2>Wire it up</h2>
      {danger.length > 0 && <ul class="warnings">{danger.map((w) => <li key={w.text} class="warn danger"><b>Fix this first</b> {w.text}</li>)}</ul>}
      {step ? (
        <section class="step-now" aria-live="polite">
          <p><b>Step {n + 1} of {all.length}</b></p>
          <p class="big">{step.say}</p>
          {step.tip && <p>{step.tip}</p>}
          {n === 0 && <p class="bad">Unplug the board from everything first.</p>}
        </section>
      ) : (
        <section class="step-now" aria-live="polite">
          <p class="big">All wired. Check it before you plug it in.</p>
          <ol>
            <li>Look for bare metal touching other bare metal.</li>
            <li>Check that nothing joins the red rail to the blue rail.</li>
            <li>Plug in the USB cable. If anything gets hot or smells, pull it out at once.</li>
          </ol>
          <div class="row"><button class="go" disabled={running.value !== 'no'} onClick={() => void upload()}>Upload the program</button><button onClick={() => { tab.value = 'doctor'; void diagnose(); }}>It isn't working</button></div>
        </section>
      )}
      <div class="row">
        <button disabled={n === 0} onClick={() => go(n - 1)}>Back</button>
        {step && <button class="go" onClick={() => go(n + 1)}>Done, next</button>}
        {n > 0 && <button onClick={() => go(0)}>Start again</button>}
        <progress max={all.length} value={n} aria-label="Steps done" />
      </div>
      <div class="scrolls" tabIndex={0}><Picture p={made} board={board} upTo={Math.min(n + 1, all.length)} /></div>
      {made.left.length > 0 && <p class="bad">Not in the picture: {made.left.join(', ')}. {made.cols === 63 ? 'They need a second breadboard. Use the wiring diagram for those.' : ''}</p>}
      <details><summary>All the steps</summary><ol class="connect">{all.map((s, i) => <li key={i}><button aria-pressed={i === n} onClick={() => go(i)}>{i < n ? '✓ ' : ''}{s.say}</button></li>)}</ol></details>
      <small>Holes a to e in one column are joined. So are f to j. The gap in the middle keeps them apart. Any hole along a rail will do. {settings.value.wirePatterns ? 'The colour of a real wire makes no difference, so use what you have.' : ''} If your board's pins point down, push it into a breadboard of its own.</small>
    </div>
  );
}

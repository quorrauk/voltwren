import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { core, sentence } from '../bridge';
import { sampleCircuit, SAMPLES, type Sample } from '../content/circuits';
import { amount, circuitKind, fits, hasSides, labels, modelOf, padsOf, PARTS, readAmount, readCircuit, SIZE, SNAPS, valueOf, type Circuit, type Dot, type Item } from '../model/circuit';
import { legsToJoin, partsNeeded, snapSteps, trouble, whatNow } from '../model/circuitwords';
import { LED_COLOURS } from '../model/parts';
import { CircuitSim, wireFlow, type Hands, type Reading } from '../sim/circuit';
import { ask, attempt, finish, say, settings } from '../state';
import { Little, Placed, spaceOf } from './CircuitParts';
import { useSound } from './sound';

interface Open { id: number; slug: string | null; circuit: Circuit; sample: Sample | null; hands: Hands }
/** The circuit on the bench. It stays open when the person looks at another page. */
const open = signal<Open | null>(null);
let opened = 0;
export const openSample = (s: Sample) => (open.value = { id: ++opened, slug: null, circuit: sampleCircuit(s), sample: s, hands: { ...s.hands } });
const fresh = (snap: boolean) => (open.value = { id: ++opened, slug: null, circuit: { name: snap ? 'My snap circuit' : 'My circuit', snap, items: [] }, sample: null, hands: {} });

export const CircuitsPage = () => (open.value ? <Bench key={open.value.id} first={open.value} /> : <List />);

// ---- the list

interface Mine { slug: string; circuit: Circuit }
function List() {
  const [mine, setMine] = useState<Mine[] | null>(null);
  const load = () => attempt('Your circuits could not be listed', async () => {
    const all = await core.circuitList();
    setMine(all.flatMap((x) => { const circuit = readCircuit(x.circuit); return circuit ? [{ slug: x.slug, circuit }] : []; }));
  });
  useEffect(() => void load(), []);
  const bin = async (m: Mine) => {
    if (!(await ask({ title: `Move "${m.circuit.name}" to the Recycle Bin?`, body: 'You can get it back from the Recycle Bin.', yes: 'Move it', no: 'Keep it', danger: true }))) return;
    await attempt('The circuit was not moved', () => core.circuitDelete(m.slug));
    await load();
  };
  const ready = (snap: boolean) => (
    <ul class="list picks">{SAMPLES.filter((s) => s.snap === snap).map((s) => <li key={s.id}><button class="open" onClick={() => openSample(s)}><b>{s.title}</b><span class="wide">{s.about}</span>{s.book && <span>Goes with Make: Electronics, {s.book.toLowerCase()}</span>}</button></li>)}</ul>
  );
  return (
    <div class="page">
      <header class="row"><h1>Circuits</h1><button class="go" onClick={() => fresh(false)}>New circuit</button><button onClick={() => fresh(true)}>New snap kit circuit</button></header>
      <p class="lead">Build with batteries, switches, transistors and chips on screen. No board and no code. Nothing here can hurt you or cost you a part.</p>
      {!!mine?.length && <section><h2>Your circuits</h2><ul class="list">{mine.map((m) => <li key={m.slug} class="row mine"><button class="open" onClick={() => (open.value = { id: ++opened, slug: m.slug, circuit: m.circuit, sample: null, hands: {} })}><b>{m.circuit.name}</b><span>{m.circuit.snap ? 'Snap kit' : 'Parts'}, {m.circuit.items.filter((i) => i.kind !== 'wire').length} pieces</span></button><button aria-label={`Delete ${m.circuit.name}`} onClick={() => void bin(m)}>Delete</button></li>)}</ul></section>}
      <section><h2>Ready to run</h2><p>Open one, try the things it suggests, then change it. The first time you change it, Voltwren keeps your copy.</p>{ready(false)}</section>
      <section><h2>With a snap-on kit</h2><p>These use the pieces that click together. When one works on screen, open "Build it" for the steps.</p>{ready(true)}</section>
    </div>
  );
}

// ---- running it

interface Live { readings: Map<string, Reading>; steady: Map<string, Reading>; short: boolean; volts: number | null; rate: number; trace: [number, number][]; time: number }
const NOTHING: Live = { readings: new Map(), steady: new Map(), short: false, volts: null, rate: 1, trace: [], time: 0 };

/** Keeps the circuit running and gives what to show. Adding or moving a part starts it again. */
function useLive(c: Circuit, hands: Hands, paused: boolean, pace: number, red: Dot | null, black: Dot | null) {
  const [live, setLive] = useState(NOTHING);
  const sim = useRef<CircuitSim | null>(null);
  const now = useRef({ paused, pace, red, black });
  now.current = { paused, pace, red, black };
  useEffect(() => { sim.current = new CircuitSim(c, hands); sim.current.follow(red, black); setLive((l) => ({ ...l, trace: [], time: 0 })); }, [c.items]);
  useEffect(() => { if (sim.current) sim.current.hands = hands; }, [hands]);
  useEffect(() => sim.current?.follow(red, black), [red?.join(), black?.join()]);
  useEffect(() => {
    let id = 0, last = performance.now(), rate = 1, sum = new Map<string, Reading>(), span = 0, steady: Live['steady'] = new Map(), turned = last, mine: CircuitSim | null = null, short = 0;
    const tick = () => {
      id = requestAnimationFrame(tick);
      const t = performance.now(), passed = t - last;
      if (passed < 30) return;
      last = t;
      const s = sim.current!, n = now.current;
      if (s !== mine) { mine = s; sum = new Map(); span = 0; turned = t; rate = 1; }
      if (n.paused) return;
      const want = (Math.min(passed, 60) / 1000) * n.pace, got = s.run(want, 16), readings = s.readings();
      rate += ((got / want) - rate) * 0.1;
      if (s.short) short = t;
      // Numbers that change 30 times a second can't be read, so average them over a quarter of a second.
      for (const [k, r] of readings) { const a = sum.get(k); if (!a) sum.set(k, { ...r, volts: r.volts * got, amps: r.amps * got, watts: r.watts * got, doing: r.doing * got, legs: r.legs.map((x) => x * got) }); else { a.volts += r.volts * got; a.amps += r.amps * got; a.watts += r.watts * got; a.doing += r.doing * got; r.legs.forEach((x, i) => (a.legs[i]! += x * got)); Object.assign(a, { broken: r.broken, warn: r.warn, hz: r.hz }); } }
      span += got;
      if (t - turned > 250 || !steady.size) {
        steady = new Map([...sum].map(([k, r]) => [k, { ...r, volts: r.volts / span, amps: r.amps / span, watts: r.watts / span, doing: r.doing / span, legs: r.legs.map((x) => x / span) }]));
        sum = new Map(); span = 0; turned = t;
      }
      setLive({ readings, steady, short: t - short < 500, volts: n.red && n.black ? s.between(n.red, n.black) : null, rate, trace: s.trace, time: s.time });
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return { live, mend: (id?: string) => sim.current?.mend(id) };
}

// ---- the editor

type Tool = { kind: string; turn: number } | { probe: 'red' | 'black' } | null;
const PACES: [number, string][] = [[10, '10 times faster'], [1, 'Normal speed'], [0.1, '10 times slower'], [0.01, '100 times slower'], [0.001, '1,000 times slower']];
const isHeld = (i: Item) => ['button', 'touch'].includes(modelOf(i)), isFlip = (i: Item) => ['switch', 'changeover'].includes(modelOf(i)), isDial = (i: Item) => ['pot', 'ldr'].includes(modelOf(i));

/** Straight wires from one dot to another, with one corner. It goes round other parts if it can. */
function wiresFor(a: Dot, b: Dot, snap: boolean, busy: Set<string>): Omit<Item, 'id'>[] {
  const out: Omit<Item, 'id'>[] = [], most = snap ? 6 : 30;
  const run = (from: Dot, to: Dot) => {
    const dx = to[0] - from[0], dy = to[1] - from[1], all = Math.abs(dx) + Math.abs(dy), turn = dx > 0 ? 0 : dx < 0 ? 2 : dy > 0 ? 1 : 3;
    for (let at = 0; at < all; at += most) out.push({ kind: 'wire', x: from[0] + Math.sign(dx) * at, y: from[1] + Math.sign(dy) * at, turn, len: Math.min(most, all - at) });
  };
  const inWay = (corner: Dot) => {
    let n = 0;
    for (const [from, to] of [[a, corner], [corner, b]] as const) for (let x = Math.min(from[0], to[0]); x <= Math.max(from[0], to[0]); x++) for (let y = Math.min(from[1], to[1]); y <= Math.max(from[1], to[1]); y++) if (busy.has(`${x},${y}`) && !(x === a[0] && y === a[1]) && !(x === b[0] && y === b[1])) n++;
    return n;
  };
  const along: Dot = [b[0], a[1]], first: Dot = [a[0], b[1]], corner = inWay(first) < inWay(along) ? first : along;
  run(a, corner); run(corner, b);
  return out;
}

/** Every dot that something lies on. */
const covered = (c: Circuit) => new Set(c.items.flatMap((i) => { const p = padsOf(i), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), out: string[] = []; for (let x = Math.min(...xs); x <= Math.max(...xs); x++) for (let y = Math.min(...ys); y <= Math.max(...ys); y++) out.push(`${x},${y}`); return out; }));

function Bench({ first }: { first: Open }) {
  const [c, setC] = useState(first.circuit);
  const [hands, setHands] = useState<Hands>(first.hands);
  const [was, setWas] = useState<Circuit[]>([]), [undone, setUndone] = useState<Circuit[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>(null);
  const [at, setAt] = useState<Dot>([1, 1]);
  const [wireFrom, setWireFrom] = useState<Dot | null>(null);
  const [paused, setPaused] = useState(false), [pace, setPace] = useState(1), [sound, setSound] = useState(false);
  const [red, setRed] = useState<Dot | null>(first.sample?.red ?? null), [black, setBlack] = useState<Dot | null>(first.sample?.black ?? null);
  const [side, setSide] = useState<'now' | 'try' | 'build'>(first.sample ? 'try' : 'now');
  const [saved, setSaved] = useState<'' | 'Saving…' | 'Saved'>(first.slug ? 'Saved' : '');
  const svg = useRef<SVGSVGElement>(null);
  const { live, mend } = useLive(c, hands, paused, pace, red, black);
  const G = spaceOf(c.snap), [w, h] = SIZE[c.snap ? 'snap' : 'parts'], M = c.snap ? 40 : 20;
  const names = useMemo(() => labels(c), [c]);
  const busyDots = useMemo(() => covered(c), [c]);
  const item = c.items.find((i) => i.id === picked) ?? null;

  // ---- saving: a moment after each change, and when the person leaves
  const slug = useRef(first.slug), waiting = useRef<Circuit | null>(null), busy = useRef<Promise<unknown>>(Promise.resolve());
  const keep = () => {
    const x = waiting.current;
    if (!x) return;
    waiting.current = null;
    busy.current = busy.current.then(() => core.circuitSave(slug.current, x)).then((s) => { slug.current = s; setSaved('Saved'); if (open.value?.id === first.id) open.value = { ...open.value, slug: s }; }, (e) => { setSaved(''); say('This circuit was not saved. ' + sentence(e)); });
  };
  useEffect(() => { if (!waiting.current) return; const t = setTimeout(keep, 500); return () => clearTimeout(t); }, [c]);
  useEffect(() => keep, []);
  const put = (next: Circuit) => {
    setC(next); if (open.value?.id === first.id) open.value = { ...open.value, circuit: next };
    waiting.current = next.name.trim() ? next : { ...next, name: 'My circuit' }; setSaved('Saving…');
  };
  const change = (items: Item[]) => { setWas((l) => [...l.slice(-80), c]); setUndone([]); put({ ...c, items }); };
  const undo = () => { const x = was.at(-1); if (x) { setWas(was.slice(0, -1)); setUndone([...undone, c]); put({ ...x, name: c.name }); } };
  const redo = () => { const x = undone.at(-1); if (x) { setUndone(undone.slice(0, -1)); setWas([...was, c]); put({ ...x, name: c.name }); } };
  const leave = () => { keep(); open.value = null; };

  const add = (bits: Omit<Item, 'id'>[]) => {
    const good = bits.filter((b) => fits({ ...b, id: 'x' }, c.snap));
    if (!good.length) return;
    if (c.items.length + good.length > 200) return say('A circuit can have up to 200 parts and wires.');
    let n = c.items.reduce((m, i) => Math.max(m, Number(/\d+$/.exec(i.id)?.[0] ?? 0)), 0);
    const made = good.map((b): Item => ({ ...b, id: `p${++n}` }));
    change([...c.items, ...made]);
    if (made[0]!.kind !== 'wire') { setPicked(made[0]!.id); setSide('now'); }
  };
  const alter = (i: Item, by: Partial<Item>) => { const next = { ...i, ...by }; if (fits(next, c.snap)) change(c.items.map((x) => (x.id === i.id ? next : x))); return next; };
  const turn = (i: Item) => {
    // Turn about the middle, as far as the dots allow, and stay on the board.
    const mid = (x: Item) => { const p = padsOf(x), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] as const; };
    const next = { ...i, turn: (i.turn + 1) % 4 }, a = mid(i), b = mid(next);
    next.x += Math.round(a[0] - b[0]); next.y += Math.round(a[1] - b[1]);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]] as const) { const t = { ...next, x: next.x + dx, y: next.y + dy }; if (t.x >= 0 && t.y >= 0 && fits(t, c.snap)) return void change(c.items.map((x) => (x.id === i.id ? t : x))); }
  };
  const remove = (i: Item) => { change(c.items.filter((x) => x.id !== i.id)); setPicked(null); svg.current?.focus(); };
  const hand = (i: Item, v: number) => { setHands((q) => { const n = { ...q, [i.id]: v }; if (open.value?.id === first.id) open.value.hands = n; return n; }); if (v) finish('did-circuit'); };

  const use = (d: Dot) => {
    if (!tool) return;
    if ('probe' in tool) { (tool.probe === 'red' ? setRed : setBlack)(d); setTool(tool.probe === 'red' && !black ? { probe: 'black' } : null); setSide('now'); return; }
    if (tool.kind === 'wire') { if (!wireFrom) return setWireFrom(d); add(wiresFor(wireFrom, d, c.snap, busyDots)); return setWireFrom(null); }
    const made = ghost(tool, d);
    if (fits(made, c.snap)) { add([made]); setTool(null); }
  };
  const ghost = (t: { kind: string; turn: number }, d: Dot): Item => {
    // Held by its middle, so it lands where the pointer is.
    const i: Item = { id: 'ghost', kind: t.kind, x: d[0], y: d[1], turn: t.turn, ...(circuitKind(t.kind)!.start && !circuitKind(t.kind)!.code && { value: circuitKind(t.kind)!.start }) };
    const p = padsOf(i), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), mid = (l: number[]) => Math.round((Math.min(...l) + Math.max(...l)) / 2);
    const x0 = Math.min(...xs) - (mid(xs) - d[0]), y0 = Math.min(...ys) - (mid(ys) - d[1]), x1 = x0 + Math.max(...xs) - Math.min(...xs), y1 = y0 + Math.max(...ys) - Math.min(...ys);
    return { ...i, x: i.x - (mid(xs) - d[0]) + Math.max(0, -x0) - Math.max(0, x1 - w + 1), y: i.y - (mid(ys) - d[1]) + Math.max(0, -y0) - Math.max(0, y1 - h + 1) };
  };

  // ---- the pointer
  const drag = useRef<{ i: Item | null; from: Dot; x: number; y: number; moved: boolean; held: boolean } | null>(null);
  const [moving, setMoving] = useState<Item | null>(null);
  const spot = (e: PointerEvent) => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()), x = q.x / G, y = q.y / G; const d: Dot = [Math.max(0, Math.min(w - 1, Math.round(x))), Math.max(0, Math.min(h - 1, Math.round(y)))]; return { d, far: Math.hypot(x - d[0], y - d[1]), x, y }; };
  const down = (e: PointerEvent) => {
    if (e.button) return;
    const s = spot(e);
    setAt(s.d);
    if (tool) { e.preventDefault(); use(s.d); return; }
    const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id'), i = c.items.find((x) => x.id === id) ?? null;
    const leg = c.items.some((x) => padsOf(x).some((p) => p[0] === s.d[0] && p[1] === s.d[1]));
    svg.current!.setPointerCapture(e.pointerId);
    if (s.far < (i ? 0.3 : 0.45) && (leg || !i)) { drag.current = { i: null, from: s.d, x: s.x, y: s.y, moved: false, held: false }; if (!leg) setPicked(null); else if (i) setPicked(i.id); return; }
    setPicked(i?.id ?? null);
    if (!i) return;
    setSide((q) => (q === 'build' ? q : 'now'));
    const held = isHeld(i);
    if (held) hand(i, 1);
    drag.current = { i, from: s.d, x: s.x, y: s.y, moved: false, held };
  };
  const move = (e: PointerEvent) => {
    const s = spot(e), g = drag.current;
    if (s.d[0] !== at[0] || s.d[1] !== at[1]) setAt(s.d);
    if (!g) return;
    if (!g.moved && Math.hypot(s.x - g.x, s.y - g.y) < 0.45) return;
    g.moved = true;
    if (!g.i) return setWireFrom(g.from);
    if (g.held) { hand(g.i, 0); g.held = false; }
    const next = { ...g.i, x: g.i.x + Math.round(s.x - g.x), y: g.i.y + Math.round(s.y - g.y) };
    if (next.x >= 0 && next.y >= 0 && fits(next, c.snap)) setMoving(next);
  };
  const up = (e: PointerEvent, lost = false) => {
    const g = drag.current;
    drag.current = null;
    if (!g) return;
    if (g.held && g.i) hand(g.i, 0);
    if (!g.i) { if (g.moved && !lost) add(wiresFor(g.from, spot(e).d, c.snap, busyDots)); return setWireFrom(null); }
    if (g.moved) { if (!lost && moving && (moving.x !== g.i.x || moving.y !== g.i.y)) change(c.items.map((x) => (x.id === g.i!.id ? moving : x))); setMoving(null); } else if (isFlip(g.i) && !lost) hand(g.i, hands[g.i.id] ? 0 : 1);
  };
  const keys = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.ctrlKey || e.metaKey) { if (e.key.toLowerCase() === 'z') { done(); if (e.shiftKey) redo(); else undo(); } else if (e.key.toLowerCase() === 'y') { done(); redo(); } return; }
    // The arrows, Enter and the letters belong to the picture, not to the buttons round it.
    if (!svg.current!.contains(e.target as Node)) { if (e.key === 'Escape') { setTool(null); setWireFrom(null); } return; }
    if (by) { done(); if (item && !tool) { const n = { x: item.x + by[0], y: item.y + by[1] }; if (n.x >= 0 && n.y >= 0) alter(item, n); } else setAt([Math.max(0, Math.min(w - 1, at[0] + by[0])), Math.max(0, Math.min(h - 1, at[1] + by[1]))]); return; }
    if (e.key === 'Escape') { done(); setTool(null); setWireFrom(null); setPicked(null); svg.current?.focus(); return; }
    if (e.key === 'Enter' || e.key === ' ') {
      if (tool) { done(); return use(at); }
      const id = (document.activeElement as HTMLElement | null)?.closest('[data-id]')?.getAttribute('data-id'), i = c.items.find((x) => x.id === id);
      if (!i) return;
      done();
      if (i.id !== picked) { setPicked(i.id); setSide('now'); } else if (isFlip(i)) hand(i, hands[i.id] ? 0 : 1); else if (isHeld(i) && !e.repeat) hand(i, 1);
      return;
    }
    if (e.key.toLowerCase() === 'r') { if (tool && 'kind' in tool) { done(); setTool({ ...tool, turn: (tool.turn + 1) % 4 }); } else if (item && item.kind !== 'wire') { done(); turn(item); } }
    if ((e.key === 'Delete' || e.key === 'Backspace') && item) { done(); remove(item); }
  };
  const keyUp = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && item && isHeld(item)) hand(item, 0); };
  const choose = (t: Tool) => { setTool(t); setWireFrom(null); setPicked(null); svg.current?.focus({ preventScroll: true }); };

  // ---- what to draw
  const seen = moving ? c.items.map((i) => (i.id === moving.id ? moving : i)) : c.items;
  const calm = settings.value.lessMotion, shown = calm ? live.steady : live.readings;
  const flow = useMemo(() => (live.steady.size && !moving ? wireFlow(c, live.steady).filter((f) => Math.abs(f.amps) > 2e-5) : []), [live.steady, c, moving]);
  const sings = Math.max(0, ...c.items.map((i) => { const r = live.readings.get(i.id); return !r || paused || r.broken ? 0 : modelOf(i) === 'buzzer' ? (r.doing > 0 ? 2300 : 0) : r.hz > 20 ? r.hz : 0; }));
  useSound(sound ? sings : 0);
  // Names go on the emptier side of a part that stands up.
  const lefts = useMemo(() => {
    const busy = covered(c);
    return new Set(c.items.filter((i) => { const p = padsOf(i), y = p[0]![1]; if (p.length !== 2 || p[0]![0] !== p[1]![0]) return false; const mid = (y + p[1]![1]) / 2, x = p[0]![0], full = (dx: number) => [1, 2].reduce((n, k) => n + (busy.has(`${x + dx * k},${mid}`) ? 3 - k : 0), 0); return x > 1 && full(1) > full(-1); }).map((i) => i.id));
  }, [c]);
  const noisy = c.items.some((i) => ['speaker', 'buzzer'].includes(modelOf(i)));
  const wrong = live.short ? 'Short circuit! A battery has an easy way back to itself. A real one would get hot, and could burn you.' : trouble(c);
  const gone = c.items.filter((i) => live.readings.get(i.id)?.broken);
  const mending = tool && 'kind' in tool ? tool : null;
  const wiring = wireFrom && (at[0] !== wireFrom[0] || at[1] !== wireFrom[1]) ? wiresFor(wireFrom, at, c.snap, busyDots) : [];
  const hint = tool ? 'probe' in tool ? `Click a dot to put the ${tool.probe} probe there.` : tool.kind === 'wire' ? wireFrom ? 'Now click where it ends.' : 'Click the dot where the wire starts.' : `Click where the ${circuitKind(tool.kind)!.name.split(',')[0]!.toLowerCase().replace('led', 'LED').replace(/npn|pnp/, (x) => x.toUpperCase())} goes. R turns it, and Esc puts it back.` : 'Drag from a dot to draw a wire. Drag a part to move it.';
  return (
    <div class="page circuits">
      <header class="row">
        <button onClick={leave}>All circuits</button>
        <input class="circuit-name" aria-label="Circuit name" maxLength={60} value={c.name} onInput={(e) => put({ ...c, name: e.currentTarget.value })} />
        <button disabled={!was.length} onClick={undo}>Undo</button><button disabled={!undone.length} onClick={redo}>Redo</button>
        <span class="saved" role="status">{saved}</span>
      </header>
      <div class="circuit-bench" onKeyDown={keys} onKeyUp={keyUp}>
        <div class="tray" role="group" aria-label="Parts to add">
          <button aria-pressed={mending?.kind === 'wire'} onClick={() => choose(mending?.kind === 'wire' ? null : { kind: 'wire', turn: 0 })}><Little kind="wire" /><span>{c.snap ? 'Snap wire' : 'Wire'}</span></button>
          {(c.snap ? SNAPS : PARTS).map((k) => <button key={k.kind} title={k.what} aria-pressed={mending?.kind === k.kind} onClick={() => choose({ kind: k.kind, turn: 0 })}><Little kind={k.kind} /><span>{k.code && <b>{k.code} </b>}{k.name}</span></button>)}
        </div>
        <div class="stage">
          <p class="hint" aria-live="polite">{hint}</p>
          <svg ref={svg} class={`circuit ${c.snap ? 'snap' : ''} ${tool ? 'placing' : ''}`} viewBox={`${-M} ${-M} ${(w - 1) * G + M * 2} ${(h - 1) * G + M * 2}`} tabindex={0} role="group" aria-label="The circuit. Tab moves between parts. Arrow keys move a part, R turns it, and Delete removes it."
            onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)}>
            {Array.from({ length: w * h }, (_, n) => <circle key={n} class="dot" cx={(n % w) * G} cy={Math.floor(n / w) * G} r={c.snap ? 4 : 1.6} />)}
            {c.snap && <>{Array.from({ length: w }, (_, n) => <text key={n} class="grid-name" x={n * G} y={-24} text-anchor="middle">{n + 1}</text>)}{Array.from({ length: h }, (_, n) => <text key={n} class="grid-name" x={-30} y={n * G + 5} text-anchor="middle">{'ABCDEFGHI'[n]}</text>)}</>}
            {[...seen].sort((a, b) => Number(a.kind !== 'wire') - Number(b.kind !== 'wire')).map((i) => (
              <g key={i.id} data-id={i.id} class={`item ${picked === i.id ? 'picked' : ''}`} role="button" tabindex={0} aria-pressed={picked === i.id} aria-label={i.kind === 'wire' ? 'Wire' : `${names.get(i.id)}, ${circuitKind(i.kind)!.name}`}>
                <Placed i={i} snap={c.snap} r={shown.get(i.id)} hand={hands[i.id]} left={lefts.has(i.id)} name={c.snap ? circuitKind(i.kind)!.code : i.kind === 'wire' ? undefined : names.get(i.id)} />
              </g>
            ))}
            {flow.map((f, n) => { const [a, b] = f.amps > 0 ? [f.from, f.to] : [f.to, f.from], mA = Math.abs(f.amps) * 1000, t = Math.max(0.15, Math.min(3, 1.4 / (1 + Math.log10(1 + mA)) ** 1.4)); return <path key={n} class="current" style={{ '--t': `${t.toFixed(1)}s`, '--w': `${Math.min(8, 3.5 + Math.log10(1 + mA) * 1.6).toFixed(1)}px`, ...(paused && { animationPlayState: 'paused' }) }} d={`M${a[0] * G} ${a[1] * G}L${b[0] * G} ${b[1] * G}`} />; })}
            {!c.snap && seen.flatMap((i) => padsOf(i).map((p, n) => <circle key={`${i.id}${n}`} class="leg-dot" cx={p[0] * G} cy={p[1] * G} r="2.6" />))}
            {wiring.map((x, n) => <g key={n} class="ghost"><Placed i={{ ...x, id: 'g' }} snap={c.snap} /></g>)}
            {mending && mending.kind !== 'wire' && <g class="ghost"><Placed i={ghost(mending, at)} snap={c.snap} /></g>}
            {tool && <circle class="here" cx={at[0] * G} cy={at[1] * G} r="8" />}
            {([['black', black], ['red', red]] as const).map(([name, d]) => d && <g key={name} class={`probe ${name}`} transform={`translate(${d[0] * G} ${d[1] * G}) scale(0.75)`}><path d={name === 'red' ? 'M0 0L-9 -26L-3 -28Z' : 'M0 0L9 -26L3 -28Z'} /><text x={name === 'red' ? -6 : 6} y="-31" text-anchor="middle">{name === 'red' ? '+' : '−'}</text></g>)}
          </svg>
          <div class="row">
            <button class="go" onClick={() => setPaused(!paused)}>{paused ? 'Carry on' : 'Pause'}</button>
            <label>Time <select value={pace} onChange={(e) => setPace(Number(e.currentTarget.value))}>{PACES.map(([n, name]) => <option key={n} value={n}>{name}</option>)}</select></label>
            {noisy && <label class="tick"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.currentTarget.checked)} /> Play the sound</label>}
            {!paused && live.rate < 0.7 && <small>This circuit changes so fast that it is running about {Math.max(2, Math.round(1 / live.rate))} times slower than that.</small>}
          </div>
          <div aria-live="polite">
            {wrong && <p class={`warn ${live.short ? 'danger' : ''}`}>{live.short && <b>Stop. </b>}{wrong}</p>}
            {gone.map((i) => <p key={i.id} class="warn danger"><b>{names.get(i.id)} broke.</b>{live.readings.get(i.id)!.broken} <button onClick={() => mend(i.id)}>Fit a new one</button></p>)}
          </div>
          <Scope red={red} black={black} live={live} pace={pace} pick={(p) => choose({ probe: p })} clear={() => { setRed(null); setBlack(null); }} />
        </div>
        <div class="about-part">
          <div class="tabs" role="tablist">{([['now', 'This part'], ...(first.sample ? [['try', 'To try']] : []), ['build', 'Build it']] as ['now' | 'try' | 'build', string][]).map(([id, name]) => <button key={id} role="tab" aria-selected={side === id} onClick={() => setSide(id)}>{name}</button>)}</div>
          <div role="tabpanel" class="inside">
            {side === 'try' && first.sample ? <>
              <p>{first.sample.about}</p><ol class="tries">{first.sample.tries.map((t) => <li key={t}>{t}</li>)}</ol>
              {first.sample.book && <p><small>It goes with Make: Electronics, third edition, {first.sample.book.toLowerCase()}. The drawing and the values here are Voltwren's own, so the book's will differ.</small></p>}
            </> : side === 'build' ? <Build c={c} pick={setPicked} /> : item ? <About i={item} name={names.get(item.id)!} r={live.steady.get(item.id)} hands={hands} hand={hand} alter={alter} turn={turn} remove={remove} copy={() => { const { id: _, ...rest } = item; const [x, y] = [[1, 2], [1, -2], [0, 3], [0, -3]].map(([dx, dy]) => [item.x + dx!, item.y + dy!]).find(([x, y]) => x! >= 0 && y! >= 0 && fits({ ...item, x: x!, y: y! }, c.snap)) ?? []; if (x !== undefined) add([{ ...rest, x, y: y! }]); }} />
              : c.items.length ? <p>Click a part to see its voltage and current, and what it is doing.</p> : <><p>Pick a part on the left, then click where it goes.</p><p>Start with a battery. Then add {c.snap ? 'an LED, a resistor and a press switch' : 'a resistor, an LED and a switch'}, and join them in a ring with wires.</p></>}
          </div>
        </div>
      </div>
    </div>
  );
}

function About({ i, name, r, hands, hand, alter, turn, remove, copy }: { i: Item; name: string; r: Reading | undefined; hands: Hands; hand: (i: Item, v: number) => void; alter: (i: Item, by: Partial<Item>) => void; turn: (i: Item) => void; remove: (i: Item) => void; copy: () => void }) {
  const k = circuitKind(i.kind)!, m = modelOf(i), v = hands[i.id];
  if (i.kind === 'wire') return <><h2>Wire</h2><p>{k.what} Ordinary wires that only cross don't join.</p><div class="row"><button onClick={() => remove(i)}>Delete</button></div></>;
  return (
    <>
      <h2>{name}: {k.name}</h2>
      <p>{k.what}</p>
      {k.unit && !k.code && <Size key={i.id} i={i} alter={alter} />}
      {m === 'led' && !k.code && <label>Colour <select value={i.colour ?? k.colour} onChange={(e) => alter(i, { colour: e.currentTarget.value })}>{Object.keys(LED_COLOURS).filter((x) => x !== 'orange').map((x) => <option key={x}>{x}</option>)}</select></label>}
      {isFlip(i) && <button aria-pressed={!!v} onClick={() => hand(i, v ? 0 : 1)}>{m === 'changeover' ? `Slide to side ${v ? 'A' : 'B'}` : v ? 'Turn off' : 'Turn on'}</button>}
      {isHeld(i) && <button class="press" aria-pressed={!!v} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hand(i, 1); }} onPointerUp={() => hand(i, 0)} onPointerCancel={() => hand(i, 0)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) hand(i, 1); } }} onKeyUp={() => hand(i, 0)} onBlur={() => v && hand(i, 0)}>Hold to press</button>}
      {isDial(i) && <label class="slide"><span>{m === 'ldr' ? 'How bright it is' : 'Turned'}</span><input type="range" min={0} max={100} value={Math.round((v ?? 0.5) * 100)} onKeyDown={(e) => e.stopPropagation()} onInput={(e) => hand(i, Number(e.currentTarget.value) / 100)} /><output>{Math.round((v ?? 0.5) * 100)}%</output></label>}
      {r && <>
        <dl class="numbers">{([['Voltage', amount(r.volts, 'V')], ['Current', amount(Math.abs(r.amps), 'A')], ['Power', amount(r.watts, 'W')]]).map(([n, x]) => <div key={n}><dt>{n}</dt><dd>{x}</dd></div>)}</dl>
        {whatNow(i, r, v).map((t) => <p key={t}>{t}</p>)}
      </>}
      <details><summary>Its legs</summary><ul>{(m === 'cap' && !hasSides(i) ? ['Either way round is fine.'] : k.legs).map((l) => <li key={l}>{l}</li>)}</ul></details>
      <div class="row"><button onClick={() => turn(i)}>Turn</button><button onClick={copy}>Copy</button><button onClick={() => remove(i)}>Delete</button></div>
    </>
  );
}

/** Pick an ordinary size, or type any. */
function Size({ i, alter }: { i: Item; alter: (i: Item, by: Partial<Item>) => void }) {
  const k = circuitKind(i.kind)!, unit = k.unit!, now = valueOf(i), name = ({ 'Ω': 'Resistance', F: 'Size', V: 'Voltage', A: 'Blows at' } as const)[unit];
  const [typed, setTyped] = useState(''), [bad, setBad] = useState(false);
  const sizes = [...new Set([...k.sizes!, now])].sort((a, b) => a - b);
  return (
    <form class="size" onKeyDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); const v = readAmount(typed, unit); setBad(v === null); if (v !== null) { alter(i, { value: v }); setTyped(''); } }}>
      <label>{name} <select value={now} onChange={(e) => alter(i, { value: Number(e.currentTarget.value) })}>{sizes.map((s) => <option key={s} value={s}>{amount(s, unit)}</option>)}</select></label>
      <label>or type it <input size={6} placeholder={unit === 'F' ? '100 µF' : unit === 'Ω' ? '4.7k' : unit === 'V' ? '9' : '1'} value={typed} onInput={(e) => { setTyped(e.currentTarget.value); setBad(false); }} /></label><button disabled={!typed.trim()}>Set</button>
      {bad && <p class="bad" role="status">{unit === 'F' ? 'Type it like 10 nF or 100 µF. Use u if you have no µ.' : unit === 'Ω' ? 'Type it like 470, 4.7k or 1M.' : `Type a number, from ${unit === 'V' ? '0.5 to 24' : '0.05 to 10'}.`}</p>}
    </form>
  );
}

/** The meter, and a graph of the last few moments. */
function Scope({ red, black, live, pace, pick, clear }: { red: Dot | null; black: Dot | null; live: Live; pace: number; pick: (p: 'red' | 'black') => void; clear: () => void }) {
  const [span, setSpan] = useState(5);
  const both = !!red && !!black, wide = span * Math.min(1, pace), W = 560, H = 96;
  let line = '', lo = 0, hi = 1;
  if (both && live.volts !== null) {
    const t = live.trace, from = live.time - wide, cols: [number, number][] = [];
    for (let n = t.length - 1; n >= 0; n--) {
      const [x, v] = t[n]!, k = Math.floor(((x - from) / wide) * (W / 2));
      if (k < 0) break;
      const c = cols[k]; if (c) { if (v < c[0]) c[0] = v; if (v > c[1]) c[1] = v; } else cols[k] = [v, v];
      if (v < lo) lo = v; if (v > hi) hi = v;
    }
    lo = Math.floor(lo); hi = Math.ceil(hi + 0.01);
    const y = (v: number) => (H - ((v - lo) / (hi - lo)) * H).toFixed(1);
    cols.forEach(([a, b], k) => { line += `${line ? 'L' : 'M'}${k * 2} ${y(b)}${b - a > 0.02 ? `L${k * 2} ${y(a)}` : ''}`; });
  }
  const moment = (s: number) => (s >= 1 ? `${+s.toFixed(1)} ${s === 1 ? 'second' : 'seconds'}` : s >= 0.001 ? `${+(s * 1000).toFixed(1)} thousandths of a second` : `${+(s * 1e6).toFixed(0)} millionths of a second`);
  return (
    <section class="scope" aria-label="Meter">
      <div class="row">
        <output class="screen" aria-label="Meter reading">{!both ? 'OFF' : live.volts === null ? '~~~~' : `${live.volts.toFixed(2)} V`}</output>
        <button onClick={() => pick('red')}>{red ? 'Move' : 'Place'} the red probe</button><button onClick={() => pick('black')}>{black ? 'Move' : 'Place'} the black probe</button>
        {(red || black) && <button onClick={clear}>Put the meter away</button>}
      </div>
      {both && (live.volts === null ? <p>A probe isn't touching anything. Put it on a leg or a wire.</p> : <>
        <svg class="trace" viewBox={`-34 -8 ${W + 40} ${H + 16}`} role="img" aria-label={`Graph of the voltage over the last ${moment(wide)}`}>
          {[lo, hi].map((v) => <g key={v}><path class="rule" d={`M0 ${v === lo ? H : 0}H${W}`} /><text x="-6" y={(v === lo ? H : 0) + 4} text-anchor="end">{v} V</text></g>)}
          {lo < 0 && <path class="rule zero" d={`M0 ${(hi / (hi - lo)) * H}H${W}`} />}
          <path class="line" d={line} />
        </svg>
        <div class="row"><label>Show <select value={span} onChange={(e) => setSpan(Number(e.currentTarget.value))}>{[1, 5, 20].map((s) => <option key={s} value={s}>the last {moment(s * Math.min(1, pace))}</option>)}</select></label></div>
      </>)}
    </section>
  );
}

/** What to get out of the box, and what joins to what. */
function Build({ c, pick }: { c: Circuit; pick: (id: string) => void }) {
  const [done, setDone] = useState<Set<string>>(new Set());
  useLayoutEffect(() => setDone(new Set()), [c.items]);
  const tick = (id: string) => setDone((q) => { const n = new Set(q); if (!n.delete(id)) n.add(id); return n; });
  if (!c.items.some((i) => i.kind !== 'wire')) return <p>Put some parts on the board first.</p>;
  const steps = c.snap ? snapSteps(c) : legsToJoin(c).map((text) => ({ id: text, text: `${text}.` }));
  const big = c.items.some((i) => i.kind === 'relay' || (modelOf(i) === 'battery' && valueOf(i) > 9));
  return (
    <>
      <h2>What you need</h2><ul class="tries">{partsNeeded(c).map((x) => <li key={x}>{x}</li>)}</ul>
      <h2>{c.snap ? 'Put the pieces on' : 'Join these legs'}</h2>
      <p>{c.snap ? 'The letters and numbers are the ones round the edge of the picture. If your base has fewer holes, start from a different one and keep the shape. Put a piece on top when another is already on its hole.' : 'Each line is one place where legs meet. On a breadboard, that is one row.'}</p>
      <ol class="build">{steps.map((s) => <li key={s.id}><label class="tick"><input type="checkbox" checked={done.has(s.id)} onChange={() => tick(s.id)} onFocus={() => c.snap && pick(s.id)} /> <span>{s.text}</span></label></li>)}</ol>
      <p class="warn">Put the battery in last, and take it out first if anything gets warm or smells.{big ? ' Check the + and − twice.' : ''}{c.snap ? ' If your lamp has a voltage printed on it, don\'t go above that.' : ''}</p>
      {c.snap && <p><small>Pieces with a chip inside, such as the music, alarm and radio ones, aren't in Voltwren.</small></p>}
    </>
  );
}

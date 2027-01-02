// Pictures of circuit parts: the standard symbols, drawn on a grid where dots are 24 apart.
import { LED_COLOURS } from '../model/parts';
import { alongWire, amount, circuitKind, hasSides, modelOf, padsOf, valueOf, type Dot, type Item } from '../model/circuit';
import type { Reading } from '../sim/circuit';

const ZIG = 'M0 0H8l2.7-7 5.4 14 5.4-14 5.4 14 5.4-14 5.4 14L40 0h8';

/** The symbol itself, before it is turned. */
function Symbol({ i, r, hand }: { i: Item; r?: Reading | undefined; hand?: number | undefined }) {
  const m = modelOf(i), k = circuitKind(i.kind)!, glow = r?.broken ? 0 : Math.max(0, r?.doing ?? 0);
  switch (m) {
    case 'battery': return <><path d="M0 0h20M28 0h20M20-13v26" /><path class="thick" d="M28-7v14" /><path class="mark" d="M9-9h6M12-12v6M33-9h6" /></>;
    case 'resistor': return <path d={ZIG} />;
    case 'ldr': return <><circle class="body" cx="24" cy="0" r="18" style={{ fill: `rgb(240 199 94 / ${0.1 + (hand ?? 0.5) * 0.7})` }} /><path d={ZIG} /><path class="thin rays" d="M4-26l9 9m-5 0h5v-5M14-31l9 9m-5 0h5v-5" /></>;
    case 'pot': return <><path d={ZIG} /><path d="M24 24V9m-4 4l4-5 4 5" /></>;
    case 'led': case 'diode': {
      const c = LED_COLOURS[i.colour ?? k.colour ?? 'red'];
      return <g style={m === 'led' ? { '--c': r?.broken ? '#4a4440' : c, '--on': glow } : undefined}>{m === 'led' && <circle class="glow" cx="24" cy="0" r="30" />}<path d="M0 0h48" /><path class={m === 'led' ? 'bulb' : 'solid'} d="M15-10v20l17-10z" /><path d="M32-10v20" />{m === 'led' && <path class="thin" d="M29-14l8-8m-5 0h5v5M21-16l8-8m-5 0h5v5" />}{k.code && <path class="mark" d="M2-9h6M5-12v6" />}</g>;
    }
    case 'button': { const y = hand ? -3 : -10; return <><path d={`M0 0h12M36 0h12M10 ${y}h28M24 ${y}v-8`} /><circle class="body" cx="13" cy="0" r="3" /><circle class="body" cx="35" cy="0" r="3" /></>; }
    case 'switch': return <><path d={hand ? 'M0 0h12M36 0h12M13 0h22' : 'M0 0h12M36 0h12M13 0l20-13'} /><circle class="body" cx="13" cy="0" r="3" /><circle class="body" cx="35" cy="0" r="3" /></>;
    case 'touch': return <><path d="M0 0h14V-8h6v16h-6V0M48 0H34v-8h-6v16h6V0" />{!!hand && <circle class="finger" cx="24" cy="0" r="13" />}</>;
    case 'changeover': return <><path d={`M0 24h12M36 0h12M36 48h12M13 24L35 ${hand ? 46 : 2}`} /><circle class="body" cx="13" cy="24" r="3" /><circle class="body" cx="35" cy="0" r="3" /><circle class="body" cx="35" cy="48" r="3" /><text class="legname" x="33" y="-6">A</text><text class="legname" x="33" y="62">B</text></>;
    case 'cap': return hasSides(i) ? <><path d="M0 0h20M20-12v24M29 0h19M32-12q-6 12 0 24" /><path class="mark" d="M9-9h6M12-12v6" /></> : <path d="M0 0h20M20-12v24M28-12v24M28 0h20" />;
    case 'lamp': return <g style={{ '--c': '#ffc23d', '--on': glow }}><circle class="glow" cx="24" cy="0" r="34" /><path d="M0 0h10M38 0h10" /><circle class="bulb" cx="24" cy="0" r="14" /><path d="M14-10l20 20M34-10L14 10" /></g>;
    case 'motor': { const s = Math.abs(r?.doing ?? 0); return <><path d="M0 0h10M38 0h10" /><circle class="body" cx="24" cy="0" r="14" /><text class="letter" x="24" y="5">M</text><g class={s > 0.02 ? `spin ${r!.doing < 0 ? 'back' : ''}` : ''} style={{ '--t': `${(0.35 / Math.max(0.1, Math.round(s * 10) / 10)).toFixed(2)}s` }}><path class="blade" d="M24-20v-5M24 20v5" /></g><path class="mark" d="M1-9h6M4-12v6" /></>; }
    case 'speaker': return <><path d="M0 0h16M34 0h14" /><path class="body" d="M16-7h9l11-9v32l-11-9h-9z" />{glow > 0.02 && <path class="wavy" d="M41-8q6 8 0 16M46-12q9 12 0 24" />}</>;
    case 'buzzer': return <><path d="M0 0h12M36 0h12" /><path class="body" d="M11 7a13 15 0 0126 0z" />{glow > 0.02 && <path class="wavy" d="M9-12q-5 6-4 12M39-12q5 6 4 12" />}<path class="mark" d="M1-9h6M4-12v6" /></>;
    case 'fuse': return <><rect class="body" x="8" y="-6" width="32" height="12" rx="3" />{r?.broken ? <path d="M0 0h18l3-4M48 0H30l-3 4" /> : <path d="M0 0h48" />}</>;
    case 'npn': case 'pnp': {
      const p = m === 'pnp';
      if (k.code) return <><circle class="body" cx="24" cy="7" r="16" /><path d="M0 0h10l7 11M48 0H38l-7 11M24 24V12M13 12h22" /><path class="solid" d={p ? 'M31 11l0-6 4 3z' : 'M38 0l-1 6-4-3z'} /></>;
      return <><circle class="body" cx="29" cy="24" r="17" /><path d="M0 24h21M21 13v22M21 19L37 8V0h11M21 29l16 11v8h11" /><path class="solid" d={p ? 'M23 18l4-6 3 5z' : 'M37 40l-6-1 3-5z'} /></>;
    }
    case 'relay': return <><rect class="body" x="-14" y="-10" width="120" height="68" rx="4" /><path d="M0 0v11M0 37v11" /><rect class={`coil ${glow > 0.5 ? 'pulling' : ''}`} x="-8" y="11" width="16" height="26" /><path class="thin" d="M8 24h46" stroke-dasharray="3 4" /><path d={`M48 24h8L84 ${glow > 0.5 ? 46 : 2}M96 0H86M96 48H86`} /><circle class="solid" cx="86" cy="0" r="2.5" /><circle class="solid" cx="86" cy="48" r="2.5" /></>;
    case '555': return <><path d="M0 0h10M0 24h10M0 48h10M0 72h10M72 0H62M72 24H62M72 48H62M72 72H62" /><rect class="body" x="9" y="-10" width="54" height="92" rx="3" /><path d="M30-10a6 6 0 0012 0" /></>;
    case 'wire': return null;
  }
}

/** Small drawing for the parts tray. */
export function Little({ kind }: { kind: string }) {
  const i: Item = { id: 'x', kind, x: 0, y: 0, turn: 0 }, pads = circuitKind(kind)!.pads, x1 = Math.max(...pads.map((p) => p[0])) * 24, y1 = Math.max(...pads.map((p) => p[1])) * 24;
  if (kind === 'wire') return <svg class="circuit-part" viewBox="-4 -14 56 28" aria-hidden="true"><path d="M4 0h40" /></svg>;
  return <svg class="circuit-part" viewBox={`-16 ${y1 ? -14 : -28} ${x1 + 32} ${y1 ? y1 + 28 : 46}`} aria-hidden="true"><Symbol i={i} /></svg>;
}

export const spaceOf = (snap: boolean) => (snap ? 46 : 24);
/** Where to write its name, and its bounding box, in picture units. */
export function boxOf(i: Item, G: number) {
  const pads = padsOf(i), xs = pads.map((p) => p[0] * G), ys = pads.map((p) => p[1] * G), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** One part in its place. */
export function Placed({ i, snap, r, hand, name, left }: { i: Item; snap: boolean; r?: Reading | undefined; hand?: number | undefined; name?: string | undefined; left?: boolean }) {
  const G = spaceOf(snap), k = circuitKind(i.kind)!, b = boxOf(i, G), pads = padsOf(i);
  if (i.kind === 'wire') {
    const line = alongWire(i), a = line[0]!, z = line.at(-1)!;
    const d = `M${a[0] * G} ${a[1] * G}L${z[0] * G} ${z[1] * G}`;
    return <><path class="hit" d={d} />{snap ? <><path class="snap-wire" d={d} />{line.map((q) => <Stud key={q.join()} at={q} G={G} />)}</> : <path class="plain-wire" d={d} />}</>;
  }
  const s = G / 24, big = k.pads.length > 2, size = k.unit && !k.code ? amount(valueOf(i), k.unit) : '';
  // An LED's arrows need a little more room.
  const gap = big ? 8 : modelOf(i) === 'led' && (i.turn === 3) === !!left ? snap ? 48 : 27 : snap ? 22 : 17, beside = left ? b.x - gap : b.x + b.w + gap, end = left ? 'end' : 'start';
  const flat = b.w > b.h, cx = b.x + b.w / 2, cy = b.y + b.h / 2, pins = modelOf(i) === '555';
  return (
    <>
      {snap ? <path class="snap-body" d={`M${pads.length > 2 ? [pads[1]!, pads[2]!, pads[0]!, pads[1]!].map((p) => `${p[0] * G} ${p[1] * G}`).join('L') : pads.map((p) => `${p[0] * G} ${p[1] * G}`).join('L')}`} />
        : <rect class="hit" x={b.x - (b.w ? 0 : 14) + (b.h ? 0 : 6)} y={b.y - (b.h ? 0 : 14) + (b.w ? 0 : 6)} width={b.w ? b.w - (b.h ? 0 : 12) : 28} height={b.h ? b.h - (b.w ? 0 : 12) : 28} />}
      <g class={`circuit-part ${r?.broken ? 'gone' : ''}`} transform={`translate(${i.x * G} ${i.y * G}) rotate(${i.turn * 90}) scale(${s})`}><Symbol i={i} r={r} hand={hand} /></g>
      {snap && pads.map((p) => <Stud key={p.join()} at={p} G={G} />)}
      {pins && pads.map((p, n) => { const inward = p[0] * G < cx - 30 ? 15 : p[0] * G > cx + 30 ? -15 : 0, down = inward ? 0 : p[1] * G < cy ? 15 : -15; return <text key={n} class="legname" x={p[0] * G + inward} y={p[1] * G + down + 4} text-anchor="middle">{n + 1}</text>; })}
      {r?.broken && <g transform={`translate(${cx} ${cy})`}><path class="smoke" d="M-5-16c-5-6 5-8 0-14M5-16c-5-6 5-8 0-14" /><path class="cross" d="M-9-9L9 9M9-9L-9 9" /></g>}
      {name && (snap ? <text class="code" x={flat ? cx : beside} y={cy + (flat ? big ? (pads[0]![1] * G > b.y + 1 ? -6 : b.h / 2 + 12) : 30 : 5)} text-anchor={flat ? 'middle' : end}>{name}</text>
        : pins ? <text class="name" x={cx} y={cy + 4} text-anchor="middle">{name}</text>
        : flat ? <text class="name" x={cx} y={modelOf(i) === 'relay' ? cy + 27 : b.y - (modelOf(i) === 'ldr' ? 34 : modelOf(i) === 'led' ? 25 : 17)} text-anchor="middle">{name} {size}</text>
        : <><text class="name" x={beside} y={cy + (size ? -2 : 4)} text-anchor={end}>{name}</text>{size && <text class="size" x={beside} y={cy + 12} text-anchor={end}>{size}</text>}</>)}
    </>
  );
}
const Stud = ({ at, G }: { at: Dot; G: number }) => <g class="stud"><circle cx={at[0] * G} cy={at[1] * G} r="9" /><circle cx={at[0] * G} cy={at[1] * G} r="4.5" /></g>;

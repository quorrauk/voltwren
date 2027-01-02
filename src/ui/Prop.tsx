import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { HIGH, SHAPES, shapeOf, spots, WIDE, type Shape } from '../model/props';

/** What is behind the lights, and what is in front of them. Our own plain outlines. */
function behind(shape: Shape): ComponentChildren {
  switch (shape) {
    case 'bracelet': return <><path class="band far" d="M60 130a140 62 0 01280 0v22a140 62 0 00-280 0z" /><path class="skin" d="M140-10c2 60-2 110-10 160-8 44-10 80-4 120h148c6-40 4-76-4-120-8-50-12-100-10-160z" /></>;
    case 'visor': return <><path class="skin" d="M200 8c-66 0-108 46-108 112 0 74 50 134 108 134s108-60 108-134C308 54 266 8 200 8z" /><path class="band" d="M44 92q156 42 312 0c6 24 2 46-8 62-90 26-206 26-296 0-10-16-14-38-8-62z" /></>;
    case 'reactor': return <><path class="skin" d="M20 270V74c40-32 104-44 126-64h108c22 20 86 32 126 64v196z" /><circle class="band" cx="200" cy="130" r="100" /><circle class="inside" cx="200" cy="130" r="46" /><path class="line" d="M200 84v92M154 130h92M168 98l64 64M232 98l-64 64" /></>;
    case 'necklace': return <><path class="skin" d="M152-10v64c0 20-50 32-112 52v170h320V106c-62-20-112-32-112-52v-64z" /><path class="cord" d="M108 84a92 128 0 00184 0" /></>;
    case 'ring': return <><circle class="band" cx="200" cy="130" r="120" /><circle class="hole" cx="200" cy="130" r="76" /></>;
    case 'grid': return <rect class="band" x="82" y="12" width="236" height="236" rx="8" />;
    case 'straight': return null;
  }
}

export type Colours = (i: number) => [number, number, number];
/** Draws the lights. `of` changes when the colours do. */
export function PropPicture({ shape, n, colours, label }: { shape: Shape; n: number; colours: Colours; label: string }) {
  const at = useMemo(() => spots(shape, n), [shape, n]);
  const lights = at.map((s, i) => {
    const c = colours(i), on = c[0] + c[1] + c[2] > 0;
    return { ...s, i, on, fill: on ? `rgb(${c.join()})` : '#3a4247' };
  });
  const draw = (l: (typeof lights)[number]) => <g key={l.i}><circle cx={l.x} cy={l.y} r={l.r} fill={l.fill} />{l.on && <circle cx={l.x} cy={l.y} r={l.r * 0.5} fill="#fff" opacity="0.45" />}</g>;
  const lit = lights.filter((l) => l.on), far = lights.filter((l) => l.back), near = lights.filter((l) => !l.back);
  const front = shape === 'bracelet';
  return (
    <svg class="prop" viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label={label}>
      {behind(shape)}
      {/* The far side of a bracelet is behind the wrist. */}
      {front && <><g class="far-lights">{far.filter((l) => l.x < 128 || l.x > 272).map(draw)}</g><path class="band" d="M60 130a140 62 0 00280 0v22a140 62 0 01-280 0z" /></>}
      <g class="halo">{lit.filter((l) => !front || !l.back || l.x < 128 || l.x > 272).map((l) => <circle key={l.i} cx={l.x} cy={l.y} r={l.r * 2.4} fill={l.fill} opacity={l.back ? 0.2 : 0.5} />)}</g>
      {near.map(draw)}
      {near.concat(far).filter((l) => l.i === 0 && !(front && l.back)).map((l) => <text key="first" class="first" x={l.x} y={l.y - l.r - 5} text-anchor="middle">1</text>)}
    </svg>
  );
}

/** Eyes notice dim light more than a screen shows it, so lift the dark end. */
export const seen = (v: number) => Math.round(255 * (v / 255) ** 0.45);

/** The shape picker, the picture, and a big dark view of it. */
export function Prop({ shape, pick, n, colours, label, children }: { shape: string | undefined; pick?: (s: Shape) => void; n: number; colours: Colours; label: string; children?: ComponentChildren }) {
  const now = shapeOf(shape), [big, setBig] = useState(false), box = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (big && !box.current!.open) box.current!.showModal(); if (!big && box.current?.open) box.current.close(); }, [big]);
  const picture = <PropPicture shape={now} n={n} colours={colours} label={`${SHAPES.find(([s]) => s === now)![1]}. ${label}`} />;
  return (
    <div class="prop-box">
      {now === 'straight' ? children ?? picture : picture}
      <div class="row">
        {pick && <label>Show it as <select value={now} onChange={(e) => pick(e.currentTarget.value as Shape)}>{SHAPES.map(([s, name]) => <option key={s} value={s}>{name}</option>)}</select></label>}
        <button onClick={() => setBig(true)}>Big view</button>
      </div>
      <dialog ref={box} class="big-prop" aria-label="Big view" onClose={() => setBig(false)}>{big && <>{picture}<button autofocus onClick={() => setBig(false)}>Close</button></>}</dialog>
    </div>
  );
}

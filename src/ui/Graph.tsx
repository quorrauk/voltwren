import { useEffect, useRef, useState } from 'preact/hooks';
import uPlot from 'uplot';
import { core } from '../bridge';
import { compare, Readings } from '../model/readings';
import { attempt, finish, project, readings, readingsTick, running, say, settings } from '../state';

type Data = (number | null)[][];
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const short = (n: number | null | undefined) => (n === null || n === undefined ? '' : Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-GB') : String(Math.round(n * 100) / 100));

/** One reading in its own strip, with its own scale. All strips share the time line and the pointer. */
function Strip({ name, data, range, last, dashed, onZoom }: { name: string; data: Data; range: [number, number] | null; last: boolean; dashed?: boolean; onZoom: (r: [number, number] | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const seen = useRef(range);
  const [at, setAt] = useState<number | null>(null);
  seen.current = range;
  const theme = settings.value.theme + settings.value.textSize;
  useEffect(() => {
    const line = (i: number): uPlot.Series => ({ stroke: css(i ? '--series-2' : '--series-1'), width: 2, dash: i ? [6, 4] : undefined, points: { show: false } });
    const axis = { stroke: css('--quiet'), grid: { stroke: css('--line'), width: 1 }, ticks: { stroke: css('--line') }, font: `12px ${css('--sans')}` };
    const u = (plot.current = new uPlot({
      width: box.current!.clientWidth, height: last ? 128 : 100, legend: { show: false }, padding: [8, 8, 0, 0],
      cursor: { sync: { key: 'bench' }, drag: { x: true, y: false, setScale: false }, points: { size: 8 } },
      scales: { x: { time: false, range: (_u, lo, hi) => seen.current ?? [lo, Math.max(hi, lo + 1)] }, y: { range: (_u, lo, hi) => (lo === null ? [0, 1] : lo === hi ? [lo - 1, hi + 1] : [lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08]) } },
      axes: [{ ...axis, size: last ? 28 : 0, show: last, values: (_u, v) => v.map((x) => `${x} s`) }, { ...axis, size: 52, space: 24 }],
      series: [{}, line(0), ...(dashed ? [line(1)] : [])],
      hooks: {
        setCursor: [(x) => setAt(x.cursor.idx ?? null)],
        setSelect: [(x) => { if (x.select.width > 5) { onZoom([x.posToVal(x.select.left, 'x'), x.posToVal(x.select.left + x.select.width, 'x')]); x.setSelect({ left: 0, width: 0, top: 0, height: 0 }, false); } }],
      },
    }, data as uPlot.AlignedData, box.current!));
    u.over.ondblclick = () => onZoom(null);
    const fit = new ResizeObserver(() => box.current && u.setSize({ width: box.current.clientWidth, height: last ? 128 : 100 }));
    fit.observe(box.current!);
    return () => { fit.disconnect(); u.destroy(); };
  }, [theme, last, dashed]);
  useEffect(() => plot.current?.setData(data as uPlot.AlignedData), [data, range]);
  const i = at ?? data[0]!.length - 1;
  return (
    <figure class="strip">
      <figcaption><b>{name}</b><output>{short(data[1]?.[i])}{dashed && ` and ${short(data[2]?.[i]) || 'no value'}`}</output></figcaption>
      <div ref={box} />
    </figure>
  );
}

export function Graph() {
  const [frozen, setFrozen] = useState<{ names: string[]; data: Data } | null>(null);
  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const [span, setSpan] = useState(30);
  const [table, setTable] = useState(false);
  const [runs, setRuns] = useState<string[]>([]);
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const [versus, setVersus] = useState<ReturnType<typeof compare> | null>(null);
  const [frame, setFrame] = useState(0);
  const slug = project.value!.slug;
  useEffect(() => void core.runList(slug).then(setRuns, () => {}), [slug]);
  // Draw at most 15 times a second, however fast the readings come.
  useEffect(() => {
    const t = setTimeout(() => setFrame(readingsTick.value), 66);
    return () => clearTimeout(t);
  }, [readingsTick.value === frame, readingsTick.value]);
  useEffect(() => { if (running.value === 'running') { setFrozen(null); setZoom(null); setVersus(null); } }, [running.value]);

  const live = readings.value;
  const now = versus ?? frozen ?? { names: live.names, data: live.data };
  const times = now.data[0]! as number[];
  const end = times.at(-1) ?? 0, start = times[0] ?? 0;
  const range: [number, number] | null = zoom ?? (versus || span === 0 ? null : [Math.max(start, end - span), Math.max(end, start + 1)]);
  // While live, only hand the visible part to the graph.
  const from = range && !frozen && !versus ? Math.max(0, times.findIndex((t) => t >= range[0]) - 1) : 0;
  const cut = (i: number) => now.data[i]!.slice(from);
  const strips = versus
    ? [...new Set(versus.names.map((n) => n.slice(0, -4)))].map((n) => {
        const i = versus.names.indexOf(`${n} (1)`), j = versus.names.indexOf(`${n} (2)`), none = versus.data[0]!.map(() => null);
        return { name: n, data: [versus.data[0]!, i < 0 ? none : versus.data[i + 1]!, j < 0 ? none : versus.data[j + 1]!] };
      })
    : now.names.map((name, i) => ({ name, data: [cut(0), cut(i + 1)] }));

  const saveRun = async () => {
    const name = `${new Date().toISOString().slice(0, 10)} run ${runs.length + 1}`;
    const csv = frozen ? Object.assign(new Readings(), frozen).csv() : live.csv();
    const ok = await attempt('The run was not saved', async () => { await core.runSave(slug, name, csv); return true; });
    if (ok) { setRuns([...runs, name].sort()); finish('did-save-run'); say(`Saved as "${name}" in the project's runs folder. It opens in Excel.`); }
  };
  const load = (name: string) => core.runRead(slug, name).then(Readings.fromCsv);
  return (
    <section class="graph" aria-label="Live graph">
      <div class="row">
        <h2>Live graph</h2>
        {now.names.length > 0 && !versus && (
          <>
            <button aria-pressed={!!frozen} onClick={() => { setFrozen(frozen ? null : { names: [...live.names], data: live.data.map((d) => [...d]) }); setZoom(null); }}>{frozen ? 'Carry on' : 'Pause'}</button>
            <label>Show <select value={span} onChange={(e) => { setSpan(Number(e.currentTarget.value)); setZoom(null); }}><option value={10}>last 10 s</option><option value={30}>last 30 s</option><option value={120}>last 2 min</option><option value={0}>everything</option></select></label>
            <button onClick={() => void saveRun()}>Save run</button>
            <button aria-pressed={table} onClick={() => setTable(!table)}>Table</button>
          </>
        )}
        {versus && <button onClick={() => setVersus(null)}>Back to live</button>}
        {zoom && <button onClick={() => setZoom(null)}>Zoom out</button>}
      </div>
      {strips.length === 0 && <p>Print a name, a colon and a number, such as <code>temp:21.5</code>, and it appears here as a graph.</p>}
      {versus && <p class="key"><i class="one" /> {pair[0]} <i class="two" /> {pair[1]}</p>}
      {frozen && range && end - start > range[1] - range[0] && (
        <label class="scroll">Look back<input type="range" min={start} max={end - (range[1] - range[0])} step="any" value={range[0]} onInput={(e) => { const a = Number(e.currentTarget.value); setZoom([a, a + range[1] - range[0]]); }} /></label>
      )}
      {strips.map((s, i) => <Strip key={`${s.name}${!!versus}`} name={s.name} data={s.data} range={range} last={i === strips.length - 1} dashed={!!versus} onZoom={(r) => { if (!frozen && !versus && r) setFrozen({ names: [...live.names], data: live.data.map((d) => [...d]) }); setZoom(r); }} />)}
      {table && !versus && now.names.length > 0 && (
        <div class="scrolls" tabIndex={0}><table><caption>The last 50 readings</caption><thead><tr><th>Seconds</th>{now.names.map((n) => <th key={n}>{n}</th>)}</tr></thead>
          <tbody>{times.slice(-50).map((t, i) => { const k = Math.max(0, times.length - 50) + i; return <tr key={k}><td>{t.toFixed(2)}</td>{now.names.map((n, j) => <td key={n}>{short(now.data[j + 1]![k])}</td>)}</tr>; }).reverse()}</tbody></table></div>
      )}
      {runs.length > 1 && (
        <form class="row" onSubmit={(e) => {
          e.preventDefault();
          void attempt('The runs could not be compared', async () => { const [a, b] = await Promise.all(pair.map(load)); setZoom(null); setVersus(compare(a!, b!)); });
        }}>
          {([0, 1] as const).map((k) => <label key={k}>{k ? 'with' : 'Compare'} <select required value={pair[k]} onChange={(e) => { const v = e.currentTarget.value; setPair(k ? [pair[0], v] : [v, pair[1]]); }}><option value="">pick a run</option>{runs.map((r) => <option key={r}>{r}</option>)}</select></label>)}
          <button disabled={!pair[0] || !pair[1] || pair[0] === pair[1]}>Compare</button>
        </form>
      )}
    </section>
  );
}

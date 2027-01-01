import { useEffect, useState } from 'preact/hooks';
import { COURSE, courseProject, firstSlip, programAt, textAt, tutorialById, typedBy, type CourseStep, type Now, type Slip, type Tutorial } from '../content/course';
import { BOARD_LIST, BOARDS } from '../model/boards';
import { kindOf } from '../model/parts';
import type { Board } from '../model/types';
import { ask, attempt, boardLine, boardName, create, done, edit, file, findings, finish, goTo, page, project, rewound, run, running, say, setWiring, show, stepping, stop, tab } from '../state';
import { core } from '../bridge';
import { Cards } from './Bench';
import { myBoard } from './Ready';

/** Opens a tutorial the person has started, or asks for a name and a board. */
export function CourseList() {
  const [picked, setPicked] = useState<Tutorial | null>(null);
  const next = COURSE.find((t) => !done.value.has(t.id));
  const pick = async (t: Tutorial) => {
    const have = (await core.listProjects().catch(() => [])).find((x) => x.meta.lesson === t.id);
    if (have && (await ask({ title: `You have already started "${have.meta.name}"`, body: 'Carry on where you left off, or start again in a new project. Your old one is kept.', yes: 'Carry on', no: 'Start again' }))) return void attempt('The project could not be opened', async () => show(await core.openProject(have.slug)));
    setPicked(t);
  };
  return (
    <section>
      <h2>Build it yourself</h2>
      <p>Start with an empty project and type every line. Read what it does, guess what will happen, then press Run and see. After number {COURSE.length}, you know your way round all of Voltwren.</p>
      <p><b>You don't need a board or any parts.</b> Everything runs in the simulator. A few steps are about a real board, and you can skip those.</p>
      {picked ? <Start key={picked.id} t={picked} close={() => setPicked(null)} /> : (
        <ul class="list lessons course-list">
          {COURSE.map((t) => <li key={t.id}><button class={`open ${t === next ? 'next' : ''}`} onClick={() => void pick(t)}><b>{t.title}</b><span class="wide">{t.what}</span><span>{t.teaches}</span>{done.value.has(t.id) ? <span class="ok">Finished</span> : t === next && <span class="ok">Do this next</span>}</button></li>)}
        </ul>
      )}
    </section>
  );
}

function Start({ t, close }: { t: Tutorial; close: () => void }) {
  const [name, setName] = useState('');
  const [board, setBoard] = useState<Board>(myBoard);
  return (
    <form class="card form" onSubmit={(e) => { e.preventDefault(); const p = courseProject(t, name.trim() || t.title.replace(/^\d+\. /, ''), board); void create(p.meta, p.wiring, p.files); }}>
      <h3>{t.title}</h3>
      <label>1. Give your project a name<input autofocus required maxLength={60} value={name} placeholder="Anything you like" onInput={(e) => setName(e.currentTarget.value)} /></label>
      <label>2. Choose a board<select value={board} onChange={(e) => setBoard(e.currentTarget.value as Board)}>{BOARD_LIST.map((b) => <option key={b} value={b}>{boardName(b)}</option>)}</select></label>
      <small>{BOARDS[board].about} No board? Pick Arduino Uno. The simulator pretends to be one.</small>
      <div class="row"><button class="go" type="submit">Make my project</button><button type="button" onClick={close}>Back to the list</button></div>
    </form>
  );
}

const KEY = 'voltwren-build-';
const recall = (slug: string) => { try { return Number(localStorage.getItem(KEY + slug)) || 0; } catch { return 0; } };

/** The steps, beside the editor. */
export function CoursePanel() {
  const p = project.value!, t = tutorialById(p.meta.lesson)!, made = t.make(p.meta.board), steps = made.steps;
  const [at, setAt] = useState(() => Math.min(recall(p.slug), steps.length));
  const go = (n: number) => { setAt(n); try { localStorage.setItem(KEY + p.slug, String(n)); } catch { /* it only loses the place */ } if (n === steps.length) finish(t.id); };
  const s = steps[at], after = COURSE[COURSE.indexOf(t) + 1];
  return (
    <div class="course">
      <h2>{t.title}</h2>
      <div class="row"><b>{s ? `Step ${at + 1} of ${steps.length}` : 'Finished'}</b><progress max={steps.length} value={at} aria-label="Steps done" /></div>
      {s ? <Step key={at} s={s} code={made.code} n={typedBy(steps, at)} back={at ? () => go(at - 1) : null} next={() => go(at + 1)} /> : (
        <section class="step-now" aria-live="polite">
          <p class="big">You built it yourself.</p>
          <p>It is your project now. Change anything you like, and press Run to see what happens.</p>
          <div class="row">
            {after ? <button class="go" onClick={() => { stop(); page.value = 'learn'; }}>Next: {after.title}</button> : <button class="go" onClick={() => { stop(); page.value = 'samples'; }}>Pick something to build</button>}
            <button onClick={() => go(0)}>Do it again</button>
          </div>
        </section>
      )}
    </div>
  );
}

interface Kit { back: (() => void) | null; next: () => void }
function Step({ s, code, n, back, next }: { s: CourseStep; code: string; n: number } & Kit) {
  return s.do === 'part' ? <PartStep s={s} back={back} next={next} /> : s.do === 'type' ? <TypeStep s={s} code={code} n={n} back={back} next={next} />
    : s.do === 'run' ? <RunStep s={s} back={back} next={next} /> : <UseStep s={s} back={back} next={next} />;
}
const Foot = ({ ok, back, next, skip }: { ok: boolean; skip?: string } & Kit) => (
  <div class="row">
    {back && <button onClick={back}>Back</button>}
    {ok ? <button class="go" onClick={next}>Next</button> : skip && <button onClick={next}>{skip}</button>}
  </div>
);

function PartStep({ s, back, next }: { s: Extract<CourseStep, { do: 'part' }> } & Kit) {
  const p = project.value!, x = s.part, pin = x.pins.signal, same = p.wiring.parts.filter((y) => y.kind === x.kind);
  const ok = same.some((y) => y.pins.signal === pin);
  return (
    <>
      <section class="step-now">
        <p class="big">{s.say}</p>
        <p>{s.why}</p>
        {!ok && <ol><li>Open the Wiring tab.</li><li>Choose "{kindOf(x.kind).name}" in the list of parts, and add it.</li><li>Set its pin to {pin}, then come back to this tab.</li></ol>}
        {ok ? <p class="ok" role="status">✓ It is in your list, on pin {pin}.</p> : same.length > 0 && <p class="bad" role="status">You have one, but it isn't on pin {pin} yet.</p>}
        {!ok && <div class="row"><button class="go" onClick={() => (tab.value = 'wiring')}>Open Wiring</button><button onClick={() => setWiring({ ...p.wiring, parts: [...p.wiring.parts.filter((y) => !(y.kind === x.kind && !y.pins.signal)), structuredClone(x)] })}>Add it for me</button></div>}
      </section>
      <Foot ok={ok} back={back} next={next} />
    </>
  );
}

function TypeStep({ s, code, n, back, next }: { s: Extract<CourseStep, { do: 'type' }>; code: string; n: number } & Kit) {
  const p = project.value!, text = p.files['main.ino'] ?? '', want = programAt(code, n), slip = firstSlip(text, want);
  const [told, setTold] = useState<Slip | null>(null);
  // What Voltwren said stops being true as soon as the code changes.
  useEffect(() => setTold(null), [text]);
  const fresh = want.filter((r) => r.fresh && r.text.trim());
  return (
    <>
      <section class="step-now">
        <p class="big">{s.say}</p>
        <pre class="type-me" tabIndex={0} aria-label="The program after this step. The marked lines are new.">{want.map((r, i) => <code key={i} class={r.fresh && r.text.trim() ? 'fresh' : ''}>{r.fresh && r.text.trim() ? <mark>{r.text}</mark> : r.text || ' '}{'\n'}</code>)}</pre>
        <small>Type the marked lines. The others are there already.</small>
        {slip ? (
          <>
            <div class="row">
              <button onClick={() => { setTold(slip); goTo.value = { file: 'main.ino', line: slip.line, n: Math.random() }; file.value = 'main.ino'; }}>Check my typing</button>
              <button onClick={() => { if (running.value === 'running') stop(); file.value = 'main.ino'; edit({ files: { ...project.value!.files, 'main.ino': textAt(code, n) } }); }}>Type it for me</button>
            </div>
            {told && <p class="bad" role="alert"><b>Line {told.line}.</b> {told.say}</p>}
          </>
        ) : <p class="ok" role="status">✓ That's right.</p>}
      </section>
      <h3>What it does</h3>
      <ul class="lines whys">{fresh.filter((r) => r.why).map((r) => <li key={r.text}><code>{r.text.trim()}</code><p>{r.why}</p></li>)}</ul>
      <Foot ok={!slip} back={back} next={next} />
    </>
  );
}

function RunStep({ s, back, next }: { s: Extract<CourseStep, { do: 'run' }> } & Kit) {
  const p = project.value!, [guess, setGuess] = useState<number | null>(null), [seen, setSeen] = useState(false);
  const on = running.value === 'running';
  useEffect(() => {
    if (!on || guess === null) return;
    // Long enough to see it before reading about it.
    const wait = setTimeout(() => setSeen(true), 2500);
    return () => clearTimeout(wait);
  }, [on, guess === null]);
  // A program left running from an earlier step would show the old code.
  useEffect(() => { if (running.value === 'running') stop(); }, []);
  return (
    <>
      <section class="step-now">
        <p class="big">{s.ask}</p>
        <fieldset disabled={seen}><legend>Your guess</legend>{s.options.map((o, i) => <label key={o} class="tick"><input type="radio" name="guess" checked={guess === i} onChange={() => setGuess(i)} /> {o}</label>)}</fieldset>
        {guess !== null && !seen && <><p>{s.act ? `Now press Run. ${s.act}` : 'Now press Run, and watch.'}</p>{!on && <button class="go" disabled={running.value !== 'no'} onClick={() => void run()}>{running.value === 'no' ? 'Run' : 'Building…'}</button>}</>}
      </section>
      {p.wiring.parts.length > 0 && (on || seen) && <Cards parts={p.wiring.parts} />}
      {seen && <section class="step-now" aria-live="polite"><p><b class={guess === s.right ? 'ok' : ''}>{guess === s.right ? '✓ You guessed right.' : `It was: ${s.options[s.right]}.`}</b></p><p>{s.then}</p></section>}
      <Foot ok={seen} back={back} next={next} skip={guess === null ? undefined : 'Skip'} />
    </>
  );
}

function UseStep({ s, back, next }: { s: Extract<CourseStep, { do: 'use' }> } & Kit) {
  const p = project.value!;
  const now: Now = { p, done: done.value, running: running.value, stepping: !!stepping.value, rewound: rewound.value !== null, checked: !!findings.value?.length && running.value === 'no', listening: !!boardLine.value, tab: tab.value };
  const met = !!s.ok?.(now), key = `${KEY}${p.slug}-${s.say}`;
  // Some steps are done on another tab, where this panel is not on the screen. CourseWatch remembers those.
  const [ok, setOk] = useState(met || seenBefore(key));
  if (met && !ok) setOk(true);
  return (
    <>
      <section class="step-now">
        {s.board && <p><b>This step needs a real board.</b> Skip it if you don't have one.</p>}
        <p class="big">{s.say}</p>
        <ol>{s.how.map((h) => <li key={h}>{h}</li>)}</ol>
        <div class="row">
          {s.go && <button class={ok ? '' : 'go'} onClick={() => { if (s.go!.tab) tab.value = s.go!.tab as typeof tab.value; else page.value = s.go!.page as typeof page.value; }}>{s.go.label}</button>}
          {s.libs && !ok && <button onClick={() => edit({ meta: { ...p.meta, libs: [...p.meta.libs, ...s.libs!] } })}>Add it for me</button>}
        </div>
        {ok && s.ok && <p class="ok" role="status">✓ Done.</p>}
      </section>
      <p>{s.why}</p>
      <Foot ok={ok || (!s.ok && !s.board)} back={back} next={next} skip={s.board ? (s.ok ? 'Skip' : 'Done, or skip') : 'Skip'} />
    </>
  );
}
const seen = new Set<string>();
const seenBefore = (key: string) => seen.has(key);

/** Notices a step being done while another tab is open, and says so. */
export function CourseWatch() {
  const p = project.value!, t = tutorialById(p.meta.lesson), s = t && tab.value !== 'lesson' ? t.make(p.meta.board).steps[recall(p.slug)] : undefined;
  const ok = s?.do === 'use' ? !!s.ok?.({ p, done: done.value, running: running.value, stepping: !!stepping.value, rewound: rewound.value !== null, checked: !!findings.value?.length && running.value === 'no', listening: !!boardLine.value, tab: tab.value })
    : s?.do === 'part' && p.wiring.parts.some((y) => y.kind === s.part.kind && y.pins.signal === s.part.pins.signal);
  const what = s && s.do !== 'run' ? s.say : '';
  useEffect(() => {
    if (!ok) return;
    const key = `${KEY}${p.slug}-${what}`;
    if (!seen.has(key)) say('Step done. Go back to the Build it yourself tab for the next one.');
    seen.add(key);
  }, [ok, what]);
  return null;
}

// The app's state, and every action that changes it.
import { computed, effect, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { core, sentence, type Port, type Script, type Settings } from './bridge';
import { BADGES } from './content/badges';
import { tutorialById } from './content/course';
import { lessonById, lessonProject, lessonSteps, mark, type Marked } from './content';
import type { Lesson } from './content/types';
import { BOARDS, samePins } from './model/boards';
import { check } from './model/checks';
import { serialSpeed } from './model/code';
import { cppProblems, pythonProblem, type Problem } from './model/errors';
import { Readings } from './model/readings';
import { withStops, type At, type Stepped } from './model/steps';
import { strains, type Strain } from './model/sums';
import { Tape } from './model/tape';
import { traps, type Finding } from './model/doctor';
import { hasTwin, readTwin, takeTwin, twinHeader } from './content/twin';
import { mainFile, type Board, type Meta, type Project, type Wiring } from './model/types';
import { runTest, startEsp32, startPython, startUno, type Engine, type Hear } from './sim/engines';
import { DARK, type Pins, type Shown } from './sim/types';
import { partDoing, standInPins, startValue, toInputs, type Bench } from './sim/world';

export type Page = 'home' | 'learn' | 'circuits' | 'bugs' | 'samples' | 'parts' | 'badges' | 'manual' | 'help' | 'settings' | 'guide' | 'project';
export type Tab = 'lesson' | 'bench' | 'wiring' | 'lights' | 'talk' | 'wireless' | 'libraries' | 'history' | 'log' | 'help' | 'along' | 'notes' | 'doctor';

export const page = signal<Page>('home');
export const tab = signal<Tab>('bench');
export const settings = signal<Settings>({ theme: 'auto', textSize: 100, easyFont: false, wirePatterns: true, lessMotion: false, roomy: false, autoBackup: true, autoUpdate: true, done: [], parts: [], who: '' });
export const project = signal<Project | null>(null);
export const file = signal('');
export const unsaved = signal(false);

export const running = signal<'no' | 'building' | 'running' | 'uploading' | 'checking'>('no');
export const status = signal<{ text: string; bad?: boolean }>({ text: 'Ready.' });
export const problems = signal<Problem[]>([]);
export const messages = signal<string[]>([]);
export const serial = signal('');
export const readings = signal(new Readings());
/** Goes up when `readings` gets new values, because it changes in place. */
export const readingsTick = signal(0);
export const pins = signal<Pins>({});
/** What the screens and colour strips show. */
export const shown = signal<Shown>(DARK);
export const bench = signal<Bench>({});
/** Parts that a real board would be harming right now. A part that burnt out stays burnt until the next run. */
export const strain = signal<Strain[]>([]);
/** Set while a program runs one line at a time: where it is, what it held the time before, and whether it is waiting. */
export const stepping = signal<{ at: At | null; before: At | null; waiting: boolean; free: boolean } | null>(null);
export const marks = signal<Marked[] | null>(null);
export const ports = signal<Port[]>([]);
export const port = signal<string | null>(null);
/** A board that has just been plugged in, until the person answers or pulls it out. */
export const plugged = signal<Port | null>(null);
/** The address the board last gave for wireless uploads. */
export const wirelessAt = signal<string | null>(null);
/** The serial speed the person picked, or null to follow the code. */
export const pickedSpeed = signal<number | null>(null);
export const speed = computed(() => pickedSpeed.value ?? (project.value ? serialSpeed(project.value) : 115200));
export const boardLine = signal<{ port: string; baud: number } | null>(null);
/** Where the cursor is in the code. */
export const cursor = signal<{ file: string; line: number } | null>(null);
export const explained = signal<string | null>(null);
/** The part whose sums are showing. */
export const pickedPart = signal<string | null>(null);
/** Text to show in the help page's search box. */
export const helpTopic = signal<string | null>(null);
/** The place in the manual that is open. Null means it is closed. */
export const manualAt = signal<{ file: string; id: string } | null>(null);
export const goTo = signal<{ file: string; line: number; n: number } | null>(null);
/** What is laid out for the printer, if anything. */
export const printing = signal<'code' | 'sheet' | null>(null);
/** True while the "search everything" box is open. */
export const searching = signal(false);
export const toast = signal<string | null>(null);

export const lesson = computed<Lesson | undefined>(() => lessonById(project.value?.meta.lesson));
export const warnings = computed(() => (project.value ? check(project.value) : []));
/** The plugged-in board, when it isn't the project's board but takes the same wiring and code. */
export const twin = computed<Board | null>(() => {
  const mine = project.value?.meta.board, its = ports.value.find((x) => x.name === port.value)?.likely;
  return mine && its && its !== mine && samePins(mine, its) ? its : null;
});
export const done = computed(() => new Set(settings.value.done));

// ---- dialogs: one at a time

export interface Ask { title: string; body: ComponentChildren; yes: string; no?: string; danger?: boolean; typed?: string }
export const asking = signal<(Ask & { answer: (yes: boolean) => void }) | null>(null);
export const ask = (a: Ask) => new Promise<boolean>((ok) => (asking.value = { ...a, answer: (y) => { asking.value = null; ok(y); } }));
export const tell = (title: string, body: ComponentChildren) => ask({ title, body, yes: 'Close' });

let toastTimer = 0;
export function say(text: string) {
  toast.value = text;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.value = null), 6000);
}
/** Runs something that can fail, and shows why in words. */
export async function attempt<T>(what: string, f: () => Promise<T>): Promise<T | undefined> {
  try {
    return await f();
  } catch (e) {
    await tell(what, sentence(e));
    return undefined;
  }
}

// ---- settings and badges

const windowsDark = signal(matchMedia('(prefers-color-scheme: dark)').matches);
export const isDark = computed(() => settings.value.theme === 'dark' || (settings.value.theme === 'auto' && windowsDark.value));
export const swapColours = () => change({ theme: isDark.value ? 'light' : 'dark' });

export function change(s: Partial<Settings>) {
  settings.value = { ...settings.value, ...s };
  core.saveSettings(settings.value).catch((e) => say('Your settings were not saved. ' + sentence(e)));
}
export function finish(id: string) {
  if (done.value.has(id)) return;
  const before = BADGES.filter((b) => b.has(done.value));
  change({ done: [...settings.value.done, id] });
  const fresh = BADGES.filter((b) => b.has(done.value) && !before.includes(b));
  if (fresh.length) say(`New badge: ${fresh.map((b) => b.name).join(', ')}`);
}

// ---- projects

let saveTimer = 0;
export function edit(p: Partial<Pick<Project, 'files' | 'wiring' | 'meta'>>) {
  if (!project.value) return;
  project.value = { ...project.value, ...p };
  unsaved.value = true;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => save(), 800);
}
export const setWiring = (wiring: Wiring) => {
  backToNow();
  edit({ wiring });
  engine?.set(inputsNow());
};
export async function save(): Promise<boolean> {
  clearTimeout(saveTimer);
  const p = project.value;
  if (!p || !unsaved.value) return true;
  try {
    await core.saveProject(p);
    if (project.value === p) unsaved.value = false;
    return true;
  } catch (e) {
    status.value = { text: 'NOT SAVED: ' + sentence(e), bad: true };
    return false;
  }
}

export function show(p: Project, on: Page = 'project') {
  stop();
  project.value = p;
  file.value = mainFile(p.meta.lang);
  unsaved.value = false;
  bench.value = Object.fromEntries(p.wiring.parts.map((x) => [x.id, startValue(x)]));
  problems.value = [];
  messages.value = [];
  marks.value = null;
  wirelessAt.value = null;
  explained.value = null;
  pickedPart.value = null;
  pickedSpeed.value = null;
  clearOutput();
  status.value = { text: 'Ready.' };
  tab.value = lessonById(p.meta.lesson) || tutorialById(p.meta.lesson) ? 'lesson' : 'bench';
  page.value = on;
  findings.value = null;
}
export async function leave() {
  if (!(await save())) {
    const go = await ask({ title: 'Your last changes are not saved', body: status.value.text, yes: 'Leave and lose them', no: 'Stay', danger: true });
    if (!go) return;
  }
  stop();
  await closeLine();
  project.value = null;
  page.value = 'home';
  void backUp();
}
export const create = (meta: Meta, wiring: Wiring, files: Record<string, string>, on?: Page) =>
  attempt('The project was not made', async () => {
    if (project.value && unsaved.value) await save();
    show(await core.createProject(meta, wiring, files), on);
  });
export async function openLesson(l: Lesson) {
  const have = (await core.listProjects().catch(() => [])).find((x) => x.meta.lesson === l.id);
  if (have) {
    const carry = await ask({ title: `You have already started "${have.meta.name}"`, body: 'Carry on where you left off, or start again in a new project. Your old one is kept.', yes: 'Carry on', no: 'Start again' });
    if (carry) return attempt('The project could not be opened', async () => show(await core.openProject(have.slug)));
  }
  const p = lessonProject(l);
  return create(p.meta, p.wiring, p.files);
}

// ---- backups

/** Why the last automatic backup failed. Shown on the Home page until one works. */
export const backupTrouble = signal<string | null>(null);
/** Backs up every project that changed. `asked` is true when the person pressed a button for it. */
export async function backUp(asked = false) {
  if (!asked && !settings.value.autoBackup) return;
  try {
    const s = await core.backupState();
    if (!s.ready || !s.folder) return;
    const r = await core.backupChanged();
    backupTrouble.value = r.problem;
    if (asked) say(r.problem ?? (r.made ? `${r.made} ${r.made === 1 ? 'project' : 'projects'} backed up.` : 'Everything is backed up already.'));
  } catch (e) {
    backupTrouble.value = sentence(e);
    if (asked) say(backupTrouble.value);
  }
}

// ---- new versions

/** A newer Voltwren that is ready to install. */
export const newer = signal<{ version: string; notes: string | null } | null>(null);
/** `asked` is true when the person pressed a button for it. Without that, being offline is not worth a message. */
export async function lookForUpdate(asked = false) {
  if (!asked && !settings.value.autoUpdate) return;
  try {
    newer.value = await core.updateCheck();
    if (asked) say(newer.value ? `Voltwren ${newer.value.version} is ready. Press Update now at the top of the page.` : 'You have the newest version.');
  } catch (e) {
    if (asked) say(sentence(e));
  }
}
export async function installUpdate() {
  if (running.value !== 'no') return void say('Press Stop first, or wait for it to finish.');
  if (!(await save())) return;
  await closeLine();
  say('Downloading the new version. Voltwren closes and opens again by itself.');
  await attempt('Voltwren was not updated', core.updateInstall);
}

// ---- running

let engine: Engine | null = null;
/** While two boards talk: takes the messages out of what this board prints. */
export const link: { filter: ((text: string) => string) | null } = { filter: null };
/** Sends text into this board's serial line just as it is. */
export const pushIn = (text: string) => engine?.type(text);
let worked = 0;
let began = 0;
let half = '';
const inputsNow = () => {
  const p = project.value!;
  return toInputs(p.wiring.parts, bench.value, p.meta.board);
};
export function setBench(id: string, value: number) {
  backToNow();
  bench.value = { ...bench.value, [id]: value };
  engine?.set(inputsNow());
}
function clearOutput() {
  serial.value = '';
  half = '';
  lastLine = '';
  readings.value = new Readings();
  readingsTick.value++;
  pins.value = {};
  shown.value = DARK;
  strain.value = [];
  tape.clear();
  held = null;
  rewound.value = null;
  tapeTick.value++;
}
/** Works out what the program is doing to the parts, the way a real circuit would feel it. */
function felt(p: Project, now: Pins, was: Strain[]): Strain[] {
  const burnt = was.filter((s) => s.level === 'burnt');
  const left = p.wiring.parts.filter((x) => !burnt.some((s) => s.part === x.id));
  const next = [...burnt, ...strains(left, p.meta.board, (x) => partDoing(x, now, p.meta.board).bright ?? 0)];
  return next.map((s) => s.text).join() === was.map((s) => s.text).join() ? was : next;
}

// ---- rewind

export const tape = new Tape();
/** Goes up now and then as the tape grows. */
export const tapeTick = signal(0);
/** The frame on the screen while the person looks back, or null for now. */
export const rewound = signal<number | null>(null);
/** What is really going on, while the screen shows the past. */
let held: { pins: Pins; shown: Shown; bench: Bench; strain: Strain[] } | null = null;
let lastLine = '', ticked = 0;
export function rewindTo(i: number) {
  const f = tape.frames[i];
  if (!f) return;
  held ??= { pins: pins.value, shown: shown.value, bench: bench.value, strain: strain.value };
  rewound.value = i;
  pins.value = f.pins;
  shown.value = f.shown;
  bench.value = f.bench;
  strain.value = f.strain;
}
export function backToNow() {
  if (!held) return;
  pins.value = held.pins;
  shown.value = held.shown;
  bench.value = held.bench;
  strain.value = held.strain;
  held = null;
  rewound.value = null;
}
/** Takes in what the simulator shows now. */
function took(p: Project, s: Pins, d: Shown, stopped?: string) {
  const now = held ?? { pins: s, shown: d, bench: bench.value, strain: strain.value };
  now.pins = s;
  now.shown = d;
  now.strain = felt(p, s, now.strain);
  // The tape stands still while the person looks back along it.
  if (held) return;
  pins.value = s;
  shown.value = d;
  strain.value = now.strain;
  const ms = performance.now() - began;
  tape.add({ ms, pins: s, shown: d, bench: now.bench, strain: now.strain, said: lastLine, stopped });
  if (stopped || ms - ticked > 250 || ms < ticked) { ticked = ms; tapeTick.value++; }
}

const KEEP_TEXT = 60_000;
/** Text from the program or the board: into the monitor, and any readings into the graph. */
export function heard(text: string, ms = performance.now() - began) {
  const all = serial.value + text;
  serial.value = all.length > KEEP_TEXT ? all.slice(all.indexOf('\n', all.length - KEEP_TEXT * 0.8) + 1) : all;
  const lines = (half + text).split('\n');
  half = lines.pop()!.slice(-1000);
  lastLine = lines.findLast((l) => l.trim())?.trim().slice(0, 200) ?? lastLine;
  let any = false;
  for (const l of lines) wirelessAt.value = /^Wireless uploads are ready at ((?:\d{1,3}\.){3}\d{1,3})\s*$/.exec(l)?.[1] ?? wirelessAt.value;
  for (const l of lines) any = readings.value.add(ms / 1000, l) || any;
  if (any) readingsTick.value++;
}

const secretStubs = async (): Promise<Record<string, string>> => {
  const names = await core.secretNames().catch(() => []);
  return { 'secrets.py': names.map((n) => `${n} = "not used in the simulator"\n`).join('') };
};

async function approve(scripts: Script[]): Promise<boolean> {
  const yes = await ask({
    title: scripts.length === 1 ? 'A library wants to run a script on this computer' : `${scripts.length} libraries want to run scripts on this computer`,
    body: scripts.map((s) => `${s.lib}:\n${s.text}`).join('\n\n'),
    typed: 'Only allow this if you trust the library\'s author. If you can\'t tell what it does, say no and look for another library.',
    yes: 'Allow this exact script', no: 'Don\'t allow', danger: true,
  });
  if (yes) await core.approveScripts(scripts);
  return yes;
}

/** Saves and builds. Gives the program for an Uno, "ready" for an ESP32, or null if it didn't work. */
export async function build(p: Project, standIn: Record<number, number> | null = null, stepped: Stepped | null = null): Promise<{ hex: string } | 'ready' | null> {
  messages.value = [];
  const line = (l: string) => {
    messages.value = [...messages.value.slice(-800), l];
    if (/^(Tool Manager|Platform Manager|Library Manager): Installing/.test(l)) status.value = { text: 'Downloading what this board needs. This only happens once, and takes a few minutes.' };
    else if (/^Compiling/.test(l)) status.value = { text: 'Building…' };
  };
  for (;;) {
    const b = await core.build(p.slug, standIn, line, stepped?.files);
    if (b.kind === 'hex') return { hex: b.hex };
    if (b.kind === 'ready') return 'ready';
    if (b.kind === 'ask') {
      if (await approve(b.scripts)) continue;
      status.value = { text: 'Stopped. The script was not allowed.', bad: true };
      return null;
    }
    failed(b.output, p, true);
    return null;
  }
}
/** `forSimulator` is true when a build for the simulator failed, and not one for the real board. */
function failed(output: string, p: Project, forSimulator = false) {
  problems.value = cppProblems(output, p.files);
  status.value = problems.value.length
    ? { text: `${problems.value.length === 1 ? 'There is 1 mistake' : `There are ${problems.value.length} mistakes`} to fix first.`, bad: true }
    : { text: 'The build failed. The messages below say why.', bad: true };
  const { standsIn } = BOARDS[p.meta.board];
  if (forSimulator && standsIn) messages.value = [...messages.value, '', standsIn];
}

/** `steps` starts the program paused on its first line. */
export async function run(steps = false) {
  const p = project.value;
  if (!p || running.value !== 'no') return;
  problems.value = [];
  marks.value = null;
  running.value = 'building';
  status.value = { text: p.meta.lang === 'cpp' ? `Building… The first time takes a few minutes, while the tools for this board download${BOARDS[p.meta.board].family === 'esp32' ? ' (they need about 7 GB of space)' : ''}.` : 'Starting…' };
  try {
    await closeLine();
    if (!(await save())) return void (running.value = 'no');
    core.historyKeep(p.slug, 'Run').catch(() => say('This version was not added to the history.'));
    let start: (h: Hear) => Engine;
    let stepped: Stepped | null = null;
    if (p.meta.lang === 'python') {
      const files = { ...(await secretStubs()), ...p.files };
      start = (h) => startPython(files, inputsNow(), h, steps);
    } else {
      const standIn = standInPins(p.meta.board, p.wiring.parts);
      if (steps) stepped = withStops(p.files);
      let b = await build(p, standIn, stepped);
      if (!b && stepped && running.value === 'building' && problems.value.length + messages.value.length) {
        // The stops can upset unusual code. Building it plainly shows whose mistake it is.
        stepped = null;
        b = await build(p, standIn);
        if (b) say('This program can\'t run one line at a time, so it is running normally.');
      }
      if (!b || running.value !== 'building') return void (running.value = 'no');
      status.value = { text: 'Starting…' };
      start = b === 'ready' ? (h) => startEsp32(p.slug, standIn, inputsNow(), h, stepped) : (h) => startUno((b as { hex: string }).hex, inputsNow(), h, stepped);
    }
    clearOutput();
    began = performance.now();
    if (steps && (stepped || p.meta.lang === 'python')) {
      stepping.value = { at: null, before: null, waiting: false, free: false };
      tab.value = 'bench';
    }
    engine = start({
      started: () => {
        began = performance.now();
        running.value = 'running';
        if (!steps) worked = window.setTimeout(() => void markWorked('Worked: ran in the simulator', p), 5000);
        status.value = { text: p.meta.board === 'esp32' || p.meta.board === 'uno' ? 'Running in the simulator.' : `Running in the simulator, on ${BOARDS[p.meta.board].family === 'uno' ? 'an older Uno' : 'an original ESP32'} standing in for your board.` };
      },
      state: (s, d) => {
        if (project.value?.slug === p.slug) took(project.value, s, d);
      },
      at: (at) => {
        const s = stepping.value;
        if (!s || s.free) return;
        stepping.value = { ...s, at, before: s.at, waiting: true };
        if (p.files[at.file] !== undefined) file.value = at.file;
      },
      text: (t, ms) => heard(link.filter ? link.filter(t) : t, ms),
      ended: (error) => {
        engine = null;
        stepping.value = null;
        clearTimeout(worked);
        running.value = 'no';
        if (error && project.value?.slug === p.slug) took(project.value, held?.pins ?? pins.value, held?.shown ?? shown.value, error.trim().split('\n').at(-1)!.slice(0, 200));
        tapeTick.value++;
        if (!error) return void (status.value = { text: p.meta.lang === 'python' && status.value.text !== 'Stopped.' ? 'The program finished.' : 'Stopped.' });
        const problem = p.meta.lang === 'python' ? pythonProblem(error) : null;
        if (problem) problems.value = [problem];
        messages.value = error.split('\n');
        status.value = { text: problem ? `Stopped at line ${problem.line}.` : error.trim().split('\n').at(-1)!.slice(0, 300), bad: true };
      },
    });
  } catch (e) {
    running.value = 'no';
    status.value = { text: sentence(e), bad: true };
  }
}
/** Keeps this version and marks it as one that worked, if it is still the version on the screen. */
async function markWorked(label: string, p: Project) {
  const now = project.value;
  if (!now || now.slug !== p.slug || now.files !== p.files || now.wiring !== p.wiring || strain.value.some((s) => s.level === 'burnt')) return;
  if (await save()) core.historyKeep(p.slug, label).catch(() => {});
}
/** Puts back the newest version that worked and differs from this one. The present version is kept first. */
export async function backToWorking() {
  const p = project.value;
  if (!p || !(await save())) return;
  if (running.value === 'running') stop();
  await attempt('Voltwren could not go back', async () => {
    await core.historyKeep(p.slug, 'Before going back');
    const all = await core.historyList(p.slug);
    // The first in the list is the version on the screen.
    const good = all.slice(1).find((h) => h.label.startsWith('Worked'));
    if (all[0]?.label.startsWith('Worked')) return void say('This version already works. Pick an older one in History if you want it.');
    if (!good) return void say('No version has worked yet. Voltwren marks one when it runs for 5 seconds with no errors.');
    const at = tab.value;
    show(await core.historyRestore(p.slug, good.id));
    tab.value = at;
    say(`You are back at the version that worked, from ${new Date(good.time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}. The other one is in History.`);
  });
}

/** Runs the next line, then waits again. */
export function nextLine() {
  const s = stepping.value;
  if (!engine || !s) return;
  stepping.value = { ...s, waiting: false, free: false };
  engine.pause(true);
}
export function carryOn() {
  const s = stepping.value;
  if (!engine || !s) return;
  stepping.value = { ...s, waiting: false, free: true };
  engine.pause(false);
}
export function stop() {
  if (engine) {
    status.value = { text: 'Stopped.' };
    engine.stop();
  } else if (running.value !== 'no') {
    status.value = { text: 'Stopping…' };
    core.cancelJob();
  }
}
export const typeIn = (text: string) => {
  if (engine) engine.type(text + '\n');
  else if (boardLine.value) core.monitorSend(text + '\n').catch((e) => say(sentence(e)));
};

/** Runs the lesson's own test on the person's code. */
export async function checkWork() {
  const p = project.value, l = lesson.value;
  if (!p || !l) return;
  if (running.value === 'running') stop();
  if (running.value !== 'no') return;
  problems.value = [];
  marks.value = null;
  running.value = 'checking';
  status.value = { text: 'Checking your work…' };
  try {
    if (!(await save())) return;
    const b = p.meta.lang === 'cpp' ? await build(p) : { files: { ...(await secretStubs()), ...p.files } };
    if (!b || b === 'ready') return;
    status.value = { text: 'Trying it out…' };
    const r = await runTest(b, lessonSteps(l, p.wiring), l.ms);
    if (r.error) {
      const problem = pythonProblem(r.error);
      if (problem) problems.value = [problem];
      status.value = { text: 'Your program stopped with an error.', bad: true };
      return;
    }
    marks.value = mark(l, r);
    const good = marks.value.every((m) => m.ok);
    status.value = good ? { text: l.set === 'bug' ? 'Fixed!' : 'That works.' } : { text: 'Not quite yet. The lesson panel shows what is left.', bad: true };
    if (good) {
      finish(l.id);
      await markWorked('Worked: passed its check', p);
    }
  } catch (e) {
    status.value = { text: sentence(e), bad: true };
  } finally {
    running.value = 'no';
  }
}

// ---- the real board

/** True while a real board is telling Voltwren what its pins are doing. */
export const mirrored = signal(false);
let twinRest = '', quiet = 0;
/** Takes the live twin's reports out of what the board sent, and puts them on the bench. */
function fromBoard(text: string): string {
  const got = takeTwin(twinRest + text), p = project.value;
  twinRest = got.rest;
  if (!p || !got.reports.length || running.value === 'running') return got.text;
  for (const r of got.reports) {
    const now = readTwin(p, r);
    pins.value = { ...pins.value, ...now.pins };
    bench.value = { ...bench.value, ...now.bench };
  }
  mirrored.value = true;
  clearTimeout(quiet);
  quiet = window.setTimeout(() => (mirrored.value = false), 3000);
  return got.text;
}
/** What went on the board last, in this sitting. */
let onBoard: { slug: string; files: Project['files'] } | null = null;

/** When each port was last there. A board leaves for a moment as it restarts, and that isn't news. */
let seen: Map<string, number> | null = null;
const AWAY = 15_000;
export async function findPorts() {
  const found = await core.listPorts().catch(() => null);
  ports.value = found ?? [];
  const now = Date.now();
  if (found) {
    const fresh = seen && found.find((x) => now - (seen!.get(x.name) ?? 0) > AWAY);
    seen = new Map([...(seen ?? []), ...found.map((x) => [x.name, now] as const)]);
    if (fresh && running.value === 'no' && !boardLine.value) plugged.value = fresh;
    if (plugged.value && !found.some((x) => x.name === plugged.value!.name)) plugged.value = null;
  }
  if (!ports.value.some((x) => x.name === port.value)) {
    port.value = (ports.value.find((x) => x.likely === project.value?.meta.board) ?? ports.value[0])?.name ?? null;
  }
}
/** Keeps twin.h in step with the pin list. */
function freshenTwin() {
  const p = project.value;
  if (!p || !hasTwin(p.files)) return;
  const text = twinHeader(p);
  if (p.files['twin.h'] !== text) edit({ files: { ...p.files, 'twin.h': text } });
}
export async function upload(installMicropython = false): Promise<void> {
  const p = project.value;
  if (!p) return;
  if (running.value === 'running') stop();
  if (running.value !== 'no') return;
  const danger = warnings.value.filter((w) => w.level === 'danger');
  if (danger.length && !installMicropython) {
    const go = await ask({ title: 'Check your wiring before you upload', body: danger.map((w) => w.text).join('\n\n'), yes: 'Upload anyway', no: 'Go back', danger: true });
    if (!go) return;
  }
  freshenTwin();
  await findPorts();
  if (!port.value) return checkBoard();
  running.value = 'uploading';
  problems.value = [];
  messages.value = [];
  status.value = { text: 'Uploading…' };
  try {
    if (!(await save())) return;
    core.historyKeep(p.slug, 'Upload').catch(() => {});
    await closeLine();
    const r = await core.upload(p.slug, port.value, installMicropython, (l) => (messages.value = [...messages.value.slice(-800), l]));
    running.value = 'no';
    if (r.kind === 'failed') return failed(r.output, p);
    if (r.kind === 'ask') return (await approve(r.scripts)) ? upload() : undefined;
    if (r.kind === 'needsMicropython') {
      const go = await ask({ title: 'Put MicroPython on this board?', body: 'This ESP32 doesn\'t have MicroPython yet. Voltwren can put it on. That wipes everything already on the board.', yes: 'Wipe it and carry on', no: 'Cancel', danger: true });
      return go ? upload(true) : void (status.value = { text: 'Not uploaded.' });
    }
    finish('did-upload');
    onBoard = { slug: p.slug, files: project.value?.files ?? p.files };
    void markWorked('Worked: went on the board', p);
    status.value = { text: 'Uploaded. Your program is running on the board.' };
    await afterUpload();
  } catch (e) {
    status.value = { text: sentence(e), bad: true };
  } finally {
    running.value = 'no';
  }
}
/** Boards with USB inside the chip leave Windows for a moment after an upload, and can come back under another name. */
async function afterUpload() {
  for (let i = 0; i < 12; i++) {
    await findPorts();
    const own = ports.value.find((x) => x.likely === project.value?.meta.board);
    if (own) port.value = own.name;
    if (port.value) {
      const text = status.value;
      await openLine(speed.value);
      if (boardLine.value) return void (status.value = text);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  status.value = { text: 'Uploaded. The board has not come back yet. Press Listen to the board when it does.' };
}
let comeBack = 0;
/** The board went away. Listens again as soon as it returns, unless something else happens first. */
function listenAgain(was: { port: string; baud: number }) {
  clearInterval(comeBack);
  comeBack = window.setInterval(async () => {
    if (running.value !== 'no' || boardLine.value) return clearInterval(comeBack);
    if (!(await core.listPorts().catch(() => [])).some((x) => x.name === was.port)) return;
    try {
      await core.monitorOpen(was.port, was.baud);
      clearInterval(comeBack);
      boardLine.value = was;
      status.value = { text: 'The board is back. Listening again.' };
    } catch { /* still busy: try again in a moment */ }
  }, 1500);
}
export async function openLine(baud: number) {
  clearInterval(comeBack);
  if (!port.value) await findPorts();
  if (!port.value) return checkBoard();
  try {
    clearOutput();
    began = performance.now();
    await core.monitorOpen(port.value, baud);
    boardLine.value = { port: port.value, baud };
  } catch (e) {
    status.value = { text: sentence(e), bad: true };
  }
}
export async function closeLine() {
  clearInterval(comeBack);
  if (!boardLine.value) return;
  boardLine.value = null;
  await core.monitorClose().catch(() => {});
}
/** Builds the program, then sends it to a board on the same Wi-Fi. */
export async function uploadWireless(address: string): Promise<void> {
  const p = project.value;
  if (!p) return;
  if (running.value === 'running') stop();
  if (running.value !== 'no') return;
  running.value = 'uploading';
  problems.value = [];
  messages.value = [];
  status.value = { text: 'Building, then sending it over Wi-Fi…' };
  try {
    core.historyKeep(p.slug, 'Upload over Wi-Fi').catch(() => {});
    const r = await core.uploadWireless(p.slug, address, (l) => (messages.value = [...messages.value.slice(-800), l]));
    running.value = 'no';
    if (r.kind === 'failed') return failed(r.output, p);
    if (r.kind === 'ask') return (await approve(r.scripts)) ? uploadWireless(address) : undefined;
    status.value = { text: 'Sent over Wi-Fi. The board is restarting with your new program.' };
    void markWorked('Worked: went on the board', p);
  } catch (e) {
    status.value = { text: sentence(e), bad: true };
  } finally {
    running.value = 'no';
  }
}
export async function checkBoard(which: string | null = null) {
  plugged.value = null;
  if (running.value === 'running') stop();
  if (running.value !== 'no') return;
  running.value = 'checking';
  status.value = { text: 'Looking for your board…' };
  await closeLine();
  const r = await attempt('The board could not be checked', () => core.checkBoard(which));
  running.value = 'no';
  status.value = { text: r?.board ? 'Your board is ready.' : 'No board is ready yet.', bad: !r?.board };
  if (!r) return;
  if (r.port) port.value = r.port;
  const wrong = r.board && project.value && r.board !== project.value.meta.board;
  await tell(r.board ? 'Your board is ready' : 'Let\'s find out what is wrong',
    r.steps.map((s) => `${s.ok ? '✓' : '✗'} ${s.step}: ${s.say}`).join('\n\n') + (wrong ? `\n\nBut this project is for the ${boardName(project.value!.meta.board)}. ${samePins(r.board!, project.value!.meta.board) ? 'Press the button at the top that offers to change it.' : 'Pick "Copy for…" in the More menu.'}` : ''));
}

// ---- why isn't it working?

/** What the check found so far, or null before one. */
export const findings = signal<Finding[] | null>(null);
/** Checks the cable, board, code and wiring in turn. `real` is false when the person only uses the simulator. */
export async function diagnose(real = true) {
  const p = project.value;
  if (!p) return;
  if (running.value === 'running') stop();
  if (running.value !== 'no') return;
  findings.value = [];
  const add = (...f: Finding[]) => { if (project.value?.slug === p.slug) findings.value = [...(findings.value ?? []), ...f]; };
  running.value = 'checking';
  status.value = { text: 'Looking for what is wrong…' };
  try {
    await save();
    if (real) {
      const line = boardLine.value;
      await closeLine();
      const c = await core.checkBoard(port.value).catch((e) => ({ steps: [{ step: 'Board', ok: false, say: sentence(e) }], board: null, port: null }));
      add(...c.steps.map((s) => ({ what: s.step, ok: s.ok, say: s.say })));
      if (c.port) port.value = c.port;
      if (c.board && c.board !== p.meta.board) add({ what: 'Right board', ok: false, say: `This project is for the ${boardName(p.meta.board)}, but the ${boardName(c.board)} is plugged in. ${samePins(c.board, p.meta.board) ? 'Use the button at the top to change the project.' : 'In the More menu, pick "Copy for…".'}` });
      if (line && c.port) port.value = line.port;
    }
    status.value = { text: 'Building your code to check it…' };
    problems.value = [];
    const built = p.meta.lang === 'python' ? 'ready' : await build(p, standInPins(p.meta.board, p.wiring.parts));
    const wrong = problems.value[0];
    if (!built) add({ what: 'Code builds', ok: false, say: wrong ? `Line ${wrong.line}: ${wrong.say}` : 'The build failed. Open Build messages to see why.', ...(wrong ? { fix: { label: `Show line ${wrong.line}`, line: wrong.line, file: wrong.file } } : {}) });
    else add(p.meta.lang === 'python' ? { what: 'Code', ok: null, say: 'Press Run to check Python code. Voltwren shows the line if something is wrong.' } : { what: 'Code builds', ok: true, say: 'The code has no spelling or bracket mistakes.' });
    const found = traps(p);
    add(...found.map((t): Finding => ({ what: 'Code makes sense', ok: false, say: `Line ${t.line}: ${t.say}`, fix: { label: `Show line ${t.line}`, line: t.line, file: t.file } })));
    if (built && !found.length && p.meta.lang === 'cpp') add({ what: 'Code makes sense', ok: true, say: 'None of the usual hidden mistakes are in it.' });
    if (real && p.meta.lang === 'cpp' && built) {
      if (onBoard?.slug !== p.slug) add({ what: 'Newest version', ok: null, say: 'Voltwren can\'t tell whether the board has this version. If you aren\'t sure, press Upload.', fix: { label: 'Upload', go: 'upload' } });
      else if (onBoard.files !== p.files) add({ what: 'Newest version', ok: false, say: 'You changed the code after the last upload, so the board still runs the old version.', fix: { label: 'Upload', go: 'upload' } });
      else add({ what: 'Newest version', ok: true, say: 'The board has this version.' });
    }
    const bad = warnings.value.filter((w) => w.level !== 'care');
    add(...bad.map((w): Finding => ({ what: 'Wiring', ok: false, say: w.text, fix: { label: 'Open Wiring', go: 'wiring' } })));
    if (!bad.length) add({ what: 'Wiring', ok: p.wiring.parts.length ? true : null, say: p.wiring.parts.length ? 'The pin list matches the code, and the voltages are safe.' : 'There are no parts in the list yet, so Voltwren can\'t check your wiring.', ...(p.wiring.parts.length ? {} : { fix: { label: 'Add parts', go: 'wiring' } as const }) });
    const n = findings.value.filter((f) => f.ok === false).length;
    status.value = n ? { text: `Found ${n} ${n === 1 ? 'thing' : 'things'} to fix.`, bad: true } : { text: 'Voltwren found nothing wrong with what it can see.' };
  } catch (e) {
    status.value = { text: sentence(e), bad: true };
  } finally {
    running.value = 'no';
  }
}

// ---- start-up

/** Opens a project the person double-clicked in Windows, or opened from Sparkbench. */
async function openedFile() {
  const p = await attempt('The project could not be opened', core.openedFile);
  if (!p) return;
  if (project.value) await leave();
  if (project.value) return say(`"${p.meta.name}" is in your projects.`); // they chose to stay
  show(p);
  readNotes(p);
  say('Opened as a new project. Read the code before you upload it.');
}

/** A project from someone else opens on its notes, when it has any. */
export const readNotes = (p: Project) => { if (p.files['notes.txt']?.trim()) tab.value = 'notes'; };
export const boardName = (b: Board) => BOARDS[b].name;

export async function startApp() {
  settings.value = await core.getSettings().catch(() => settings.value);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => (windowsDark.value = e.matches));
  effect(() => {
    const s = settings.value, root = document.documentElement;
    root.dataset.theme = s.theme;
    root.style.fontSize = `${s.textSize}%`;
    root.classList.toggle('easy-font', s.easyFont);
    root.classList.toggle('still', s.lessMotion);
    root.classList.toggle('roomy', s.roomy);
  });
  await core.onSerial((t) => heard(fromBoard(t)), (why) => {
    const was = boardLine.value;
    if (!was) return;
    boardLine.value = null;
    status.value = { text: `${why} Voltwren will listen again when it can.`, bad: true };
    listenAgain(was);
  });
  addEventListener('beforeunload', () => void save());
  if (core.window() === 'main') {
    void lookForUpdate();
    setInterval(() => void lookForUpdate(), 6 * 3600_000);
    void backUp();
    setInterval(() => void save().then(() => backUp()), 30 * 60_000);
    void findPorts();
    setInterval(() => running.value === 'no' && !document.hidden && void findPorts(), 4000);
    await core.onOpened(() => void openedFile());
    await openedFile();
  }
}

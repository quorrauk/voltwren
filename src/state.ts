// The app's state, and every action that changes it.
import { computed, effect, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { core, sentence, type Port, type Script, type Settings } from './bridge';
import { BADGES } from './content/badges';
import { lessonById, lessonProject, lessonSteps, mark, type Marked } from './content';
import type { Lesson } from './content/types';
import { BOARDS, samePins } from './model/boards';
import { check } from './model/checks';
import { serialSpeed } from './model/code';
import { cppProblems, pythonProblem, type Problem } from './model/errors';
import { Readings } from './model/readings';
import { mainFile, type Board, type Meta, type Project, type Wiring } from './model/types';
import { runTest, startEsp32, startPython, startUno, type Engine, type Hear } from './sim/engines';
import { DARK, type Pins, type Shown } from './sim/types';
import { standInPins, startValue, toInputs, type Bench } from './sim/world';

export type Page = 'home' | 'learn' | 'bugs' | 'samples' | 'parts' | 'badges' | 'help' | 'settings' | 'project';
export type Tab = 'lesson' | 'bench' | 'wiring' | 'libraries' | 'history' | 'log' | 'help';

export const page = signal<Page>('home');
export const tab = signal<Tab>('bench');
export const settings = signal<Settings>({ theme: 'auto', textSize: 100, easyFont: false, wirePatterns: true, lessMotion: false, done: [], parts: [], who: '' });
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
export const marks = signal<Marked[] | null>(null);
export const ports = signal<Port[]>([]);
export const port = signal<string | null>(null);
/** The serial speed the person picked, or null to follow the code. */
export const pickedSpeed = signal<number | null>(null);
export const speed = computed(() => pickedSpeed.value ?? (project.value ? serialSpeed(project.value) : 115200));
export const boardLine = signal<{ port: string; baud: number } | null>(null);
export const explained = signal<string | null>(null);
/** Text to show in the help page's search box. */
export const helpTopic = signal<string | null>(null);
export const goTo = signal<{ file: string; line: number; n: number } | null>(null);
/** True while the code is laid out for the printer. */
export const printing = signal(false);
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

export function show(p: Project) {
  stop();
  project.value = p;
  file.value = mainFile(p.meta.lang);
  unsaved.value = false;
  bench.value = Object.fromEntries(p.wiring.parts.map((x) => [x.id, startValue(x)]));
  problems.value = [];
  messages.value = [];
  marks.value = null;
  explained.value = null;
  pickedSpeed.value = null;
  clearOutput();
  status.value = { text: 'Ready.' };
  tab.value = lessonById(p.meta.lesson) ? 'lesson' : 'bench';
  page.value = 'project';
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
}
export const create = (meta: Meta, wiring: Wiring, files: Record<string, string>) =>
  attempt('The project was not made', async () => show(await core.createProject(meta, wiring, files)));
export async function openLesson(l: Lesson) {
  const have = (await core.listProjects().catch(() => [])).find((x) => x.meta.lesson === l.id);
  if (have) {
    const carry = await ask({ title: `You have already started "${have.meta.name}"`, body: 'Carry on where you left off, or start again in a new project. Your old one is kept.', yes: 'Carry on', no: 'Start again' });
    if (carry) return attempt('The project could not be opened', async () => show(await core.openProject(have.slug)));
  }
  const p = lessonProject(l);
  return create(p.meta, p.wiring, p.files);
}

// ---- running

let engine: Engine | null = null;
let began = 0;
let half = '';
const inputsNow = () => {
  const p = project.value!;
  return toInputs(p.wiring.parts, bench.value, p.meta.board);
};
export function setBench(id: string, value: number) {
  bench.value = { ...bench.value, [id]: value };
  engine?.set(inputsNow());
}
function clearOutput() {
  serial.value = '';
  half = '';
  readings.value = new Readings();
  readingsTick.value++;
  pins.value = {};
  shown.value = DARK;
}

const KEEP_TEXT = 60_000;
/** Text from the program or the board: into the monitor, and any readings into the graph. */
export function heard(text: string, ms = performance.now() - began) {
  const all = serial.value + text;
  serial.value = all.length > KEEP_TEXT ? all.slice(all.indexOf('\n', all.length - KEEP_TEXT * 0.8) + 1) : all;
  const lines = (half + text).split('\n');
  half = lines.pop()!.slice(-1000);
  let any = false;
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
async function build(p: Project, standIn: Record<number, number> | null = null): Promise<{ hex: string } | 'ready' | null> {
  messages.value = [];
  const line = (l: string) => {
    messages.value = [...messages.value.slice(-800), l];
    if (/^(Tool Manager|Platform Manager|Library Manager): Installing/.test(l)) status.value = { text: 'Downloading what this board needs. This only happens once, and takes a few minutes.' };
    else if (/^Compiling/.test(l)) status.value = { text: 'Building…' };
  };
  for (;;) {
    const b = await core.build(p.slug, standIn, line);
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

export async function run() {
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
    if (p.meta.lang === 'python') {
      const files = { ...(await secretStubs()), ...p.files };
      start = (h) => startPython(files, inputsNow(), h);
    } else {
      const standIn = standInPins(p.meta.board, p.wiring.parts);
      const b = await build(p, standIn);
      if (!b || running.value !== 'building') return void (running.value = 'no');
      status.value = { text: 'Starting…' };
      start = b === 'ready' ? (h) => startEsp32(p.slug, standIn, inputsNow(), h) : (h) => startUno(b.hex, inputsNow(), h);
    }
    clearOutput();
    began = performance.now();
    engine = start({
      started: () => {
        began = performance.now();
        running.value = 'running';
        status.value = { text: p.meta.board === 'esp32' || p.meta.board === 'uno' ? 'Running in the simulator.' : `Running in the simulator, on ${BOARDS[p.meta.board].family === 'uno' ? 'an older Uno' : 'an original ESP32'} standing in for your board.` };
      },
      state: (s, d) => {
        pins.value = s;
        shown.value = d;
      },
      text: heard,
      ended: (error) => {
        engine = null;
        running.value = 'no';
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
    if (good) finish(l.id);
  } catch (e) {
    status.value = { text: sentence(e), bad: true };
  } finally {
    running.value = 'no';
  }
}

// ---- the real board

export async function findPorts() {
  ports.value = await core.listPorts().catch(() => []);
  if (!ports.value.some((x) => x.name === port.value)) {
    port.value = (ports.value.find((x) => x.likely === project.value?.meta.board) ?? ports.value[0])?.name ?? null;
  }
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
export async function checkBoard() {
  if (running.value === 'running') stop();
  if (running.value !== 'no') return;
  running.value = 'checking';
  status.value = { text: 'Looking for your board…' };
  await closeLine();
  const r = await attempt('The board could not be checked', () => core.checkBoard(null));
  running.value = 'no';
  status.value = { text: r?.board ? 'Your board is ready.' : 'No board is ready yet.', bad: !r?.board };
  if (!r) return;
  if (r.port) port.value = r.port;
  const wrong = r.board && project.value && r.board !== project.value.meta.board;
  await tell(r.board ? 'Your board is ready' : 'Let\'s find out what is wrong',
    r.steps.map((s) => `${s.ok ? '✓' : '✗'} ${s.step}: ${s.say}`).join('\n\n') + (wrong ? `\n\nBut this project is for the ${boardName(project.value!.meta.board)}. ${samePins(r.board!, project.value!.meta.board) ? 'Press the button at the top that offers to change it.' : 'Pick "Copy for…" in the More menu.'}` : ''));
}

// ---- start-up

/** Opens a project the person double-clicked in Windows, or opened from Sparkbench. */
async function openedFile() {
  const p = await attempt('The project could not be opened', core.openedFile);
  if (!p) return;
  if (project.value) await leave();
  if (project.value) return say(`"${p.meta.name}" is in your projects.`); // they chose to stay
  show(p);
  say('Opened as a new project. Read the code before you upload it.');
}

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
  });
  await core.onSerial((t) => heard(t), (why) => {
    const was = boardLine.value;
    if (!was) return;
    boardLine.value = null;
    status.value = { text: `${why} Voltwren will listen again when it can.`, bad: true };
    listenAgain(was);
  });
  addEventListener('beforeunload', () => void save());
  if (core.window() === 'main') {
    await core.onOpened(() => void openedFile());
    await openedFile();
  }
}

// A pretend core for the screen tests, which run in a plain browser. Never part of the real app.
import { useFake, type Bridge, type Kept, type Log } from '../src/bridge';
import type { Project } from '../src/model/types';

export function install() {
  const projects = new Map<string, Project>();
  const kept = new Map<string, { k: Kept; p: Project }[]>();
  const runs = new Map<string, Map<string, string>>();
  const logs = new Map<string, Log>();
  let settings = { theme: 'light', textSize: 100, easyFont: false, wirePatterns: true, lessMotion: false, done: [], parts: [], who: '' } as Awaited<ReturnType<Bridge['getSettings']>>;
  let secrets: string[] = [], ready = false, folder: string | null = null, n = 0;
  const calls: string[] = [];
  const copy = <T>(x: T): T => structuredClone(x);
  // A test sets these to steer the pretend core.
  const steer = { hex: {} as Record<string, string>, build: null as unknown, board: null as unknown, upload: null as unknown, opened: null as unknown, plugged: null as unknown };
  Object.assign(window, { fake: { projects, calls, steer, kept, runs, get settings() { return settings; } } });
  const b: Partial<Bridge> = {
    getSettings: async () => copy(settings),
    saveSettings: async (s) => void (settings = copy(s)),
    listProjects: async () => [...projects.values()].map((p) => ({ slug: p.slug, meta: p.meta, changed: Date.now() })),
    createProject: async (meta, wiring, files) => {
      const p = { slug: `p${++n}`, meta, wiring, files };
      projects.set(p.slug, copy(p));
      return copy(p);
    },
    openProject: async (s) => copy(projects.get(s)!),
    saveProject: async (p) => void projects.set(p.slug, copy(p)),
    deleteProject: async (s) => void projects.delete(s),
    importSketch: async () => null, importShared: async () => null,
    shareWarnings: async (s) => ({ maybePatent: projects.get(s)!.meta.maybePatent, secrets: [] }),
    exportShared: async () => (calls.push('share'), true),
    historyKeep: async (s, label) => { const l = kept.get(s) ?? []; l.unshift({ k: { id: String(++n), time: new Date().toISOString(), label }, p: copy(projects.get(s)!) }); kept.set(s, l); },
    historyList: async (s) => (kept.get(s) ?? []).map((x) => x.k),
    historyRestore: async (s, id) => { const p = copy(kept.get(s)!.find((x) => x.k.id === id)!.p); projects.set(s, copy(p)); return p; },
    logRead: async (s) => logs.get(s) ?? { entries: [], problems: [] },
    logAdd: async (s, text) => { const l = copy(logs.get(s) ?? { entries: [], problems: [] }); l.entries.push({ n: l.entries.length + 1, time: new Date().toISOString(), who: settings.who, text, photos: [], fingerprint: 'ab'.repeat(32) }); logs.set(s, l); return l; },
    logExport: async () => true,
    runSave: async (s, name, csv) => { const m = runs.get(s) ?? new Map(); m.set(name, csv); runs.set(s, m); },
    runList: async (s) => [...(runs.get(s)?.keys() ?? [])],
    runRead: async (s, name) => runs.get(s)!.get(name)!,
    secretNames: async () => secrets, secretSet: async (x) => void (secrets = [...new Set([...secrets, x])]), secretDelete: async (x) => void (secrets = secrets.filter((y) => y !== x)),
    backupState: async () => ({ ready, folder }), backupSetUp: async () => ((ready = true), 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789'), backupFolder: async () => ((folder = 'C:\\OneDrive\\Backups'), true),
    backupNow: async () => 'vw-1.vwbackup', backupRestore: async () => null,
    openedFile: async () => { const p = steer.opened; steer.opened = null; if (!p) return null; const made = { slug: `p${++n}`, ...copy(p) } as Project; projects.set(made.slug, made); return copy(made); },
    onOpened: async (f) => (Object.assign(window, { fileOpened: f }), () => {}),
    build: async (slug, _standIn, on) => {
      on('Compiling .pio/build/uno/src/main.ino.cpp.o');
      if (steer.build) return steer.build as never;
      const p = projects.get(slug)!;
      const hex = steer.hex[p.files['main.ino']!] ?? steer.hex['*'];
      return hex ? { kind: 'hex', hex } : { kind: 'failed', output: 'no compiled program for this test' };
    },
    approveScripts: async () => void calls.push('approve'),
    upload: async (_s, port, install) => (calls.push(`upload ${port} ${install}`), (typeof steer.upload === 'function' ? steer.upload(install) : { kind: 'done' })),
    cancelJob: async () => {}, simStart: async () => {}, simSend: async () => {}, simStop: async () => {},
    librarySearch: async (w) => [{ name: 'Servo', owner: 'arduino-libraries', version: '1.2.2', description: `Found for ${w}` }],
    libraryLicences: async () => [{ lib: 'Servo', licence: 'LGPL-2.1', share: false }, { lib: 'Risky', licence: 'GPL-3.0', share: true }],
    listPorts: async () => steer.plugged ? steer.plugged as never : (steer.board ? [{ name: 'COM3', label: 'Arduino Uno', likely: 'uno' }] : []),
    checkBoard: async () => (steer.board ?? { steps: [{ step: 'Cable', ok: false, say: "Windows can't see a board." }], board: null, port: null }) as never,
    monitorOpen: async () => void calls.push('open'), monitorClose: async () => {}, monitorSend: async (t) => void calls.push(`send ${t.trim()}`), monitorWindow: async () => {},
    onSerial: async (text, end) => void Object.assign(window, { boardSays: text, boardGoes: end }),
    window: () => (location.hash === '#monitor' ? 'monitor' : 'main'),
  };
  useFake(b as Bridge);
}

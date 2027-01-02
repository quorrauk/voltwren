// A pretend core for the screen tests, which run in a plain browser. Never part of the real app.
import { useFake, type Bridge, type Kept, type Log } from '../src/bridge';
import type { Project } from '../src/model/types';

export function install() {
  const projects = new Map<string, Project>();
  const circuits = new Map<string, unknown>();
  const kept = new Map<string, { k: Kept; p: Project }[]>();
  const runs = new Map<string, Map<string, string>>();
  const logs = new Map<string, Log>();
  let settings = { theme: 'light', textSize: 100, easyFont: false, wirePatterns: true, lessMotion: false, roomy: false, autoBackup: true, autoUpdate: true, done: [], parts: [], who: '' } as Awaited<ReturnType<Bridge['getSettings']>>;
  let secrets: string[] = [], ready = false, folder: string | null = null, n = 0;
  const calls: string[] = [];
  const copy = <T>(x: T): T => structuredClone(x);
  // A test sets these to steer the pretend core.
  const steer = { hex: {} as Record<string, string>, build: null as unknown, board: null as unknown, upload: null as unknown, opened: null as unknown, plugged: null as unknown, parts: null as unknown, stepped: null as unknown, missing: [] as string[], newer: null as unknown };
  // The simulated ESP32s. A test plays the board: it says things, and sees what goes in.
  const sims: { slug: string; on: (kind: 'serial' | 'event' | 'end', text: string) => void }[] = [], sent: string[][] = [[], []];
  Object.assign(window, { fake: { circuits, sims, sent, projects, calls, steer, kept, runs, get settings() { return settings; } } });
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
    circuitList: async () => [...circuits].map(([slug, c]) => ({ slug, circuit: copy(c), changed: 1 })).reverse(),
    circuitSave: async (slug, c) => { const s = slug ?? `c${++n}`; circuits.set(s, copy(c)); return s; },
    circuitDelete: async (s) => void circuits.delete(s),
    importSketch: async () => null, importShared: async () => null,
    shareWarnings: async (s) => ({ maybePatent: projects.get(s)!.meta.maybePatent, secrets: [] }),
    exportKicad: async (_: string, text: string) => (calls.push('kicad'), ((window as unknown as { netlist: string }).netlist = text), true),
    exportShared: async () => (calls.push('share'), true),
    historyKeep: async (s, label) => { const l = kept.get(s) ?? []; const same = l[0] && JSON.stringify(l[0].p) === JSON.stringify(projects.get(s)); if (same) { if (label.startsWith('Worked') && !l[0]!.k.label.startsWith('Worked')) l[0]!.k.label = label; return; } l.unshift({ k: { id: String(++n), time: new Date().toISOString(), label }, p: copy(projects.get(s)!) }); kept.set(s, l); },
    historyList: async (s) => (kept.get(s) ?? []).map((x) => x.k),
    historyRestore: async (s, id) => { const p = copy(kept.get(s)!.find((x) => x.k.id === id)!.p); projects.set(s, copy(p)); return p; },
    logRead: async (s) => logs.get(s) ?? { entries: [], problems: [] },
    logAdd: async (s, text) => { const l = copy(logs.get(s) ?? { entries: [], problems: [] }); l.entries.push({ n: l.entries.length + 1, time: new Date().toISOString(), who: settings.who, text, photos: [], fingerprint: 'ab'.repeat(32) }); logs.set(s, l); return l; },
    logExport: async () => true,
    runSave: async (s, name, csv) => { const m = runs.get(s) ?? new Map(); m.set(name, csv); runs.set(s, m); },
    runList: async (s) => [...(runs.get(s)?.keys() ?? [])],
    runRead: async (s, name) => runs.get(s)!.get(name)!,
    secretNames: async () => secrets, secretSet: async (x) => void (secrets = [...new Set([...secrets, x])]), secretDelete: async (x) => void (secrets = secrets.filter((y) => y !== x)),
    projectsFolder: async () => ({ folder: 'C:\\Users\\me\\Documents\\Voltwren', usual: true }), projectsFolderPick: async (usual) => (calls.push(`folder ${usual}`), { folder: 'D:\\My code', mine: 2, there: 1 }), projectsFolderUse: async (c) => void calls.push(`folder copy ${c}`),
    backupState: async () => ({ ready, folder, last: null }), backupSetUp: async () => ((ready = true), 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789'), backupFolder: async () => ((folder = 'C:\\OneDrive\\Backups'), true),
    backupNow: async () => 'vw-1.vwbackup', backupRestore: async () => null, updateCheck: async () => steer.newer as never, updateInstall: async () => void calls.push('update'), backupChanged: async () => (calls.push('backup'), { made: 1, problem: null }), backupRestoreAll: async () => ({ opened: 2, failed: 0 }),
    openedFile: async () => { const p = steer.opened; steer.opened = null; if (!p) return null; const made = { slug: `p${++n}`, ...copy(p) } as Project; projects.set(made.slug, made); return copy(made); },
    onOpened: async (f) => (Object.assign(window, { fileOpened: f }), () => {}),
    build: async (slug, _standIn, on, stepped) => {
      on('Compiling .pio/build/uno/src/main.ino.cpp.o');
      if (steer.build) return steer.build as never;
      const p = projects.get(slug)!;
      if (stepped) return steer.stepped as never;
      const hex = steer.hex[p.files['main.ino']!] ?? steer.hex['*'];
      return hex ? { kind: 'hex', hex } : { kind: 'failed', output: 'no compiled program for this test' };
    },
    openTerminal: async (s) => void calls.push(`terminal ${s}`),
    wirelessReady: async () => steer.missing,
    uploadWireless: async (_s, to) => (calls.push(`wireless ${to}`), { kind: 'done' }),
    importParts: async () => steer.parts as never, ownParts: async () => [],
    approveScripts: async () => void calls.push('approve'),
    upload: async (_s, port, install) => (calls.push(`upload ${port} ${install}`), (typeof steer.upload === 'function' ? steer.upload(install) : { kind: 'done' })),
    cancelJob: async () => {}, 
    simStart: async (second, slug, on) => { sims[+second] = { slug, on }; },
    simSend: async (second, inputs) => void sent[+second]!.push(...inputs.map((x) => JSON.stringify(x))),
    simStop: async (second) => void delete sims[+second],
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

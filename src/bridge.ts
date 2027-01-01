// The only door between the screens and the core. Nothing else in src/ may import Tauri.
import { Channel, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Circuit } from './model/circuit';
import type { Board, Meta, Project, Wiring } from './model/types';

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  textSize: number;
  easyFont: boolean;
  wirePatterns: boolean;
  lessMotion: boolean;
  roomy: boolean;
  autoBackup: boolean;
  autoUpdate: boolean;
  done: string[];
  parts: string[];
  who: string;
}
export interface Listed { slug: string; meta: Meta; changed: number }
export interface Script { lib: string; sha: string; text: string }
export type Built = { kind: 'hex'; hex: string } | { kind: 'ready' } | { kind: 'ask'; scripts: Script[] } | { kind: 'failed'; output: string };
export type Uploaded = { kind: 'done' } | { kind: 'needsMicropython' } | { kind: 'ask'; scripts: Script[] } | { kind: 'failed'; output: string };
/** One part from the person's Sparkbench list. */
export interface OwnPart { name: string; match: string[] }
export interface Port { name: string; label: string; likely: Board | null }
export interface BoardCheck { steps: { step: string; ok: boolean; say: string }[]; board: Board | null; port: string | null }
export interface Kept { id: string; time: string; label: string }
export interface LogEntry { n: number; time: string; who: string; text: string; photos: { file: string; sha256: string }[]; fingerprint: string }
export interface Log { entries: LogEntry[]; problems: string[] }
export interface Library { name: string; owner: string; version: string; description: string }
export interface Licence { lib: string; licence: string; share: boolean }
export type SimInput = { t: 'pin'; gpio: number; level: boolean } | { t: 'adc'; gpio: number; value: number } | { t: 'sonar'; trig: number; echo: number; mm: number } | { t: 'i2c'; addr: number; reg: number; bytes: number[] } | { t: 'serial'; text: string };

const lines = (on: (l: string) => void) => {
  const c = new Channel<string>();
  c.onmessage = on;
  return c;
};

const real = {
  getSettings: () => invoke<Settings>('get_settings'),
  saveSettings: (settings: Settings) => invoke<void>('save_settings', { settings }),
  listProjects: () => invoke<Listed[]>('list_projects'),
  createProject: (meta: Meta, wiring: Wiring, files: Record<string, string>) => invoke<Project>('create_project', { meta, wiring, files }),
  openProject: (slug: string) => invoke<Project>('open_project', { slug }),
  saveProject: (project: Project) => invoke<void>('save_project', { project }),
  deleteProject: (slug: string) => invoke<void>('delete_project', { slug }),
  circuitList: () => invoke<{ slug: string; circuit: unknown; changed: number }[]>('circuit_list'),
  /** Gives the circuit's short name. Without one, it makes a new file. */
  circuitSave: (slug: string | null, circuit: Circuit) => invoke<string>('circuit_save', { slug, circuit }),
  circuitDelete: (slug: string) => invoke<void>('circuit_delete', { slug }),
  importSketch: (board: Board) => invoke<Project | null>('import_sketch', { board }),
  /** A shared project the person opened from Windows, or null. */
  openedFile: () => invoke<Project | null>('opened_file'),
  onOpened: (f: () => void) => listen('opened', f),
  importShared: () => invoke<Project | null>('import_shared'),
  shareWarnings: (slug: string) => invoke<{ maybePatent: boolean; secrets: string[] }>('share_warnings', { slug }),
  exportKicad: (slug: string, text: string) => invoke<boolean>('export_kicad', { slug, text }),
  exportShared: (slug: string) => invoke<boolean>('export_shared', { slug }),
  historyList: (slug: string) => invoke<Kept[]>('history_list', { slug }),
  historyKeep: (slug: string, label: string) => invoke<void>('history_keep', { slug, label }),
  historyRestore: (slug: string, id: string) => invoke<Project>('history_restore', { slug, id }),
  logRead: (slug: string) => invoke<Log>('log_read', { slug }),
  logAdd: (slug: string, text: string, withPhoto: boolean) => invoke<Log | null>('log_add', { slug, text, withPhoto }),
  logPhoto: (slug: string, file: string) => invoke<string>('log_photo', { slug, file }),
  logExport: (slug: string) => invoke<boolean>('log_export', { slug }),
  runSave: (slug: string, name: string, csv: string) => invoke<void>('run_save', { slug, name, csv }),
  runList: (slug: string) => invoke<string[]>('run_list', { slug }),
  runRead: (slug: string, name: string) => invoke<string>('run_read', { slug, name }),
  secretNames: () => invoke<string[]>('secret_names'),
  secretSet: (name: string, value: string) => invoke<void>('secret_set', { name, value }),
  secretDelete: (name: string) => invoke<void>('secret_delete', { name }),
  projectsFolder: () => invoke<{ folder: string; usual: boolean }>('projects_folder'),
  /** Shows a folder window, or takes Documents\\Voltwren. Nothing changes until projectsFolderUse. */
  projectsFolderPick: (usual: boolean) => invoke<{ folder: string; mine: number; there: number } | null>('projects_folder_pick', { usual }),
  /** Voltwren closes and opens again. */
  projectsFolderUse: (copy: boolean) => invoke<void>('projects_folder_use', { copy }),
  backupState: () => invoke<{ ready: boolean; folder: string | null; last: string | null }>('backup_state'),
  backupSetUp: (passphrase: string) => invoke<string>('backup_set_up', { passphrase }),
  backupFolder: () => invoke<boolean>('backup_folder'),
  backupNow: (slug: string) => invoke<string>('backup_now', { slug }),
  updateCheck: () => invoke<{ version: string; notes: string | null } | null>('update_check'),
  /** Installs the version that updateCheck found. The app closes and opens again. */
  updateInstall: () => invoke<void>('update_install'),
  /** Backs up every project that changed since its last backup. */
  backupChanged: () => invoke<{ made: number; problem: string | null }>('backup_changed'),
  /** Opens the newest backup of every project in a folder the person picks, or null. */
  backupRestoreAll: (key: string) => invoke<{ opened: number; failed: number } | null>('backup_restore_all', { key }),
  backupRestore: (key: string) => invoke<string | null>('backup_restore', { key }),
  /** `standIn` says which simulator pin plays each of the board's pins, when they differ. `stepped` is a copy of the code with stops in it, for the simulator only. */
  build: (slug: string, standIn: Record<number, number> | null, on: (l: string) => void, stepped: Record<string, string> | null = null) => invoke<Built>('build', { slug, standIn, stepped, lines: lines(on) }),
  approveScripts: (scripts: Script[]) => invoke<void>('approve_scripts', { scripts }),
  upload: (slug: string, port: string, installMicropython: boolean, on: (l: string) => void) => invoke<Uploaded>('upload', { slug, port, installMicropython, lines: lines(on) }),
  cancelJob: () => invoke<void>('cancel_job'),
  /** `second` picks the other simulator, for when two boards talk. */
  simStart: (second: boolean, slug: string, on: (kind: 'serial' | 'event' | 'end', text: string) => void) => {
    const events = new Channel<['serial' | 'event' | 'end', string]>();
    events.onmessage = ([k, t]) => on(k, t);
    return invoke<void>('sim_start', { second, slug, events });
  },
  simSend: (second: boolean, inputs: SimInput[]) => invoke<void>('sim_send', { second, inputs }),
  simStop: (second: boolean) => invoke<void>('sim_stop', { second }),
  librarySearch: (words: string) => invoke<Library[]>('library_search', { words }),
  libraryLicences: (slug: string) => invoke<Licence[]>('library_licences', { slug }),
  openTerminal: (slug: string) => invoke<void>('open_terminal', { slug }),
  /** Upload over Wi-Fi, to the address the board printed. */
  uploadWireless: (slug: string, address: string, on: (l: string) => void) => invoke<Uploaded>('upload_wireless', { slug, address, lines: lines(on) }),
  /** Makes the password for wireless uploads, if there isn't one yet. */
  wirelessReady: () => invoke<string[]>('wireless_ready'),
  /** Names from a Sparkbench parts file the person picks, or null. */
  importParts: () => invoke<OwnPart[] | null>('import_parts'),
  ownParts: () => invoke<OwnPart[]>('own_parts'),
  listPorts: () => invoke<Port[]>('list_ports'),
  checkBoard: (port: string | null) => invoke<BoardCheck>('check_board', { port }),
  monitorOpen: (port: string, baud: number) => invoke<void>('monitor_open', { port, baud }),
  monitorClose: () => invoke<void>('monitor_close'),
  monitorSend: (text: string) => invoke<void>('monitor_send', { text }),
  monitorWindow: () => invoke<void>('monitor_window'),
  onSerial: async (text: (t: string) => void, end: (why: string) => void) => {
    await listen<string>('serial', (e) => text(e.payload));
    await listen<string>('serial-end', (e) => end(e.payload));
  },
  /** "main", or "monitor" for the separate serial window. */
  window: () => (window as unknown as { __TAURI_INTERNALS__?: { metadata?: { currentWindow?: { label?: string } } } }).__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? 'main',
};
export type Bridge = typeof real;

export let core: Bridge = real;
/** For the screen tests, which run in a plain browser with a pretend core. */
export const useFake = (b: Bridge) => void (core = b);
/** The core sends plain sentences. Anything else is a fault of ours. */
export const sentence = (e: unknown) => (typeof e === 'string' ? e : e instanceof Error ? e.message : 'Something went wrong.');

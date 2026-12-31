import { useEffect, useState } from 'preact/hooks';
import { core } from '../bridge';
import { ask, attempt, backUp, change, lookForUpdate, say, settings, show } from '../state';

export function SettingsPage() {
  const s = settings.value;
  return (
    <div class="page settings">
      <h1>Settings</h1>
      <section class="card">
        <h2>How it looks</h2>
        <label>Colours <select value={s.theme} onChange={(e) => change({ theme: e.currentTarget.value as 'auto' })}><option value="auto">Same as Windows</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <label class="slide"><span>Text size</span><input type="range" min={80} max={200} step={10} value={s.textSize} onChange={(e) => change({ textSize: Number(e.currentTarget.value) })} /><output>{s.textSize}%</output></label>
        <label class="tick"><input type="checkbox" checked={s.easyFont} onChange={(e) => change({ easyFont: e.currentTarget.checked })} /> Use OpenDyslexic, a font some people with dyslexia prefer</label>
        <label class="tick"><input type="checkbox" checked={s.wirePatterns} onChange={(e) => change({ wirePatterns: e.currentTarget.checked })} /> Give each wire a line pattern as well as a colour</label>
        <label class="tick"><input type="checkbox" checked={s.lessMotion} onChange={(e) => change({ lessMotion: e.currentTarget.checked })} /> Less movement on screen</label>
      </section>
      <Secrets />
      <Backup />
      <section class="card">
        <h2>About</h2>
        <p>Voltwren {__VERSION__}. No accounts and no tracking. It goes online to download board tools and libraries, when you search for a library, and to look for a new version.</p>
        <label class="tick"><input type="checkbox" checked={s.autoUpdate} onChange={(e) => change({ autoUpdate: e.currentTarget.checked })} /> Look for a new version by itself. It asks before it installs one</label>
        <button onClick={() => void lookForUpdate(true)}>Look for a new version now</button>
        <p>Voltwren uses open-source software. The licences are in the LICENCES folder where Voltwren is installed. The ESP32 simulator is a separate program under the GPL, with its source details beside it.</p>
      </section>
    </div>
  );
}

function Secrets() {
  const [names, setNames] = useState<string[]>([]);
  const [name, setName] = useState('WIFI_PASSWORD');
  const [value, setValue] = useState('');
  const load = () => core.secretNames().then(setNames, () => {});
  useEffect(() => void load(), []);
  return (
    <section class="card">
      <h2>Secrets</h2>
      <p>Wi-Fi names, passwords and keys. Windows Credential Manager keeps them, so they are never in your projects or backups. Your code uses them by name.</p>
      <ul class="plain">{names.map((n) => <li key={n} class="row"><code>{n}</code><button onClick={async () => { if (await ask({ title: `Forget ${n}?`, body: 'Projects that use it won\'t build until you add it again.', yes: 'Forget it', no: 'Keep it' })) { await attempt('It was not removed', () => core.secretDelete(n)); void load(); } }}>Forget</button></li>)}</ul>
      <form class="row" onSubmit={async (e) => { e.preventDefault(); if (await attempt('The secret was not saved', async () => { await core.secretSet(name, value); return true; })) { setValue(''); say(`${name} saved.`); void load(); } }}>
        <label>Name<input required pattern="[A-Z][A-Z0-9_]*" title="Capital letters, numbers and _ only" value={name} onInput={(e) => setName(e.currentTarget.value.toUpperCase())} /></label>
        <label>Value<input required type="password" autocomplete="off" value={value} onInput={(e) => setValue(e.currentTarget.value)} /></label>
        <button>Save</button>
      </form>
    </section>
  );
}

function Backup() {
  const [state, setState] = useState<{ ready: boolean; folder: string | null; last: string | null }>({ ready: false, folder: null, last: null });
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [key, setKey] = useState('');
  const load = () => core.backupState().then(setState, () => {});
  useEffect(() => void load(), []);
  return (
    <section class="card">
      <h2>Backup</h2>
      <p>Voltwren locks a copy of a project and puts it in a folder that OneDrive, Google Drive or Dropbox copies online. They can't read it.</p>
      {!state.ready ? (
        <form onSubmit={async (e) => {
          e.preventDefault();
          const code = await attempt('Backups were not set up', () => core.backupSetUp(pass));
          if (!code) return;
          setPass(''); setAgain('');
          await ask({ title: 'Write this recovery key on paper', body: <><p>If you forget your passphrase, this is the only way to open your backups. Voltwren won't show it again, and nobody can look it up for you.</p><p class="recovery">{code}</p></>, yes: 'I have written it down' });
          void load();
        }}>
          <label>Passphrase, at least 12 characters<input type="password" autocomplete="new-password" minLength={12} required value={pass} onInput={(e) => setPass(e.currentTarget.value)} /></label>
          <label>The same again<input type="password" autocomplete="new-password" required value={again} onInput={(e) => setAgain(e.currentTarget.value)} /></label>
          {again && pass !== again && <p class="bad">These don't match.</p>}
          <button class="go" disabled={pass.length < 12 || pass !== again}>Set up backups</button>
        </form>
      ) : (
        <>
          <p>{state.folder ? <>Backups go to <code>{state.folder}</code>. {state.last ? `The last one was made on ${new Date(state.last).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'None have been made yet.'}</> : 'Now pick the folder.'}</p>
          <button class={state.folder ? '' : 'go'} onClick={async () => { if (await attempt('The folder was not set', core.backupFolder)) await backUp(true); void load(); }}>{state.folder ? 'Change the folder' : 'Pick a folder'}</button>
          {state.folder && <button onClick={async () => { await backUp(true); void load(); }}>Back up everything now</button>}
          <label class="tick"><input type="checkbox" checked={settings.value.autoBackup} onChange={(e) => change({ autoBackup: e.currentTarget.checked })} /> Back up by itself, when you leave a project and every half hour</label>
        </>
      )}
      <h3>Open a backup</h3>
      <form class="row" onSubmit={async (e) => {
        e.preventDefault();
        const slug = await attempt('The backup was not opened', () => core.backupRestore(key));
        setKey('');
        if (slug) { await attempt('The project could not be opened', async () => show(await core.openProject(slug))); say('Opened as a new project. Nothing was overwritten.'); }
      }}>
        <label>Passphrase or recovery key<input type="password" autocomplete="off" required value={key} onInput={(e) => setKey(e.currentTarget.value)} /></label>
        <button>Choose one backup…</button>
        <button type="button" disabled={!key} onClick={async () => {
          const r = await attempt('The backups were not opened', () => core.backupRestoreAll(key));
          if (!r) return;
          setKey('');
          say(`${r.opened} ${r.opened === 1 ? 'project' : 'projects'} opened.${r.failed ? ` ${r.failed} could not be opened.` : ''} They are on the Projects page.`);
        }}>New computer? Open them all…</button>
      </form>
      <small>Your Wi-Fi passwords and badges aren't in the backups.</small>
    </section>
  );
}

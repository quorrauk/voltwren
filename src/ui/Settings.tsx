import { useEffect, useState } from 'preact/hooks';
import { core } from '../bridge';
import { Comfort } from './Comfort';
import { ask, attempt, backUp, change, leave, lookForUpdate, page, project, say, settings, show } from '../state';

export function SettingsPage() {
  const s = settings.value;
  return (
    <div class="page settings">
      <h1>Settings</h1>
      <section class="card">
        <h2>How it looks</h2>
        <Comfort />
      </section>
      <Folder />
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

/** Where projects are saved. The core shows the folder window, so this screen can't name a folder. */
function Folder() {
  const [now, setNow] = useState<{ folder: string; usual: boolean } | null>(null);
  useEffect(() => void core.projectsFolder().then(setNow, () => {}), []);
  const pick = async (usual: boolean) => {
    // Nothing may be half saved while Voltwren closes and opens again.
    if (project.value) { await leave(); if (project.value) return; page.value = 'settings'; }
    const f = await attempt('The folder was not changed', () => core.projectsFolderPick(usual));
    if (!f) return;
    const n = (x: number) => (x === 1 ? '1 project' : `${x} projects`);
    let copy = f.mine > 0;
    const go = await ask({
      title: 'Use this folder for your projects?',
      body: <><p><code>{f.folder}</code></p>
        {f.there > 0 && <p>It already has {n(f.there)} in it. {f.there === 1 ? 'It' : 'They'} will be in your list.</p>}
        {f.mine > 0 && <><label class="tick"><input type="checkbox" defaultChecked onChange={(e) => (copy = e.currentTarget.checked)} /> Copy my {n(f.mine)} there too</label><p>If you untick this, they stay where they are, but they won't be in your list. Your old folder isn't deleted either way.</p></>}
        <p>Voltwren closes and opens again.</p></>,
      yes: 'Use this folder', no: 'Cancel',
    });
    if (go) await attempt('The folder was not changed', () => core.projectsFolderUse(copy));
  };
  return (
    <section class="card">
      <h2>Projects folder</h2>
      <p>{now && <>Your projects are saved in <code>{now.folder}</code>. </>}Each one has its own folder in there.</p>
      <div class="row"><button onClick={() => void pick(false)}>Choose another folder…</button>{now && !now.usual && <button onClick={() => void pick(true)}>Go back to Documents</button>}</div>
    </section>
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
          say(`${r.opened} ${r.opened === 1 ? 'project' : 'projects'} opened.${r.failed ? ` ${r.failed} could not be opened.` : ''} They are on the Home page.`);
        }}>New computer? Open them all…</button>
      </form>
      <small>Your Wi-Fi passwords and badges aren't in the backups.</small>
    </section>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { core, sentence, type Kept, type Library, type Licence, type Log } from '../bridge';
import { ask, attempt, backToWorking, change, edit, finish, project, save, say, settings, show, tab } from '../state';

const time = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function LibrariesPanel() {
  const p = project.value!;
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Library[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [lic, setLic] = useState<Licence[] | null>(null);
  const nameOf = (l: string) => l.slice(0, l.lastIndexOf('@'));
  return (
    <>
      <h2>Libraries in this project</h2>
      {p.meta.libs.length === 0 ? <p>None. Search below to add one.</p> : (
        <ul class="plain">{p.meta.libs.map((l) => <li key={l} class="row"><span><b>{nameOf(l)}</b> version {l.slice(l.lastIndexOf('@') + 1)}</span><button onClick={() => edit({ meta: { ...p.meta, libs: p.meta.libs.filter((x) => x !== l) } })}>Remove</button></li>)}</ul>
      )}
      <button onClick={() => void attempt('The licences could not be read', async () => { await save(); setLic(await core.libraryLicences(p.slug)); })}>Check licences</button>
      {lic && (lic.length === 0 ? <p>Nothing to check yet. Build the project once first, so the libraries are downloaded.</p> : (
        <table><thead><tr><th>Library</th><th>Licence</th><th>What it means</th></tr></thead><tbody>
          {lic.map((l) => <tr key={l.lib}><td>{l.lib}</td><td>{l.licence}</td><td class={l.share ? 'bad' : ''}>{l.share ? 'Share your code: if you sell or give away your product, you may have to publish your own code.' : l.licence === 'Not stated' ? 'Unknown. Ask the author before you sell anything with it.' : 'Usually fine to sell. Keep its licence text with your product.'}</td></tr>)}
        </tbody></table>
      ))}
      <h2>Add a library</h2>
      <form class="row" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await attempt('The search did not work', () => core.librarySearch(q.trim()));
        setBusy(false);
        if (r) setFound(r);
      }}>
        <input aria-label="Search for a library" placeholder="Try: servo, display, temperature" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <button disabled={busy || q.trim().length < 2}>{busy ? 'Searching…' : 'Search'}</button>
      </form>
      <small>The search needs the internet. It sends only the words you type.</small>
      {found && found.length === 0 && <p>Nothing found. Try a shorter word.</p>}
      <ul class="plain">{found?.map((l) => {
        const spec = `${l.owner}/${l.name}@${l.version}`;
        return <li key={spec}><div class="row"><b>{l.name}</b><span>{l.version}, by {l.owner}</span><button disabled={p.meta.libs.some((x) => nameOf(x) === `${l.owner}/${l.name}`)} onClick={() => edit({ meta: { ...project.value!.meta, libs: [...project.value!.meta.libs, spec] } })}>Add</button></div><p>{l.description}</p></li>;
      })}</ul>
    </>
  );
}

export function HistoryPanel() {
  const slug = project.value!.slug;
  const [all, setAll] = useState<Kept[]>([]);
  const load = () => attempt('The history could not be read', async () => setAll(await core.historyList(slug)));
  useEffect(() => void load(), []);
  return (
    <>
      <h2>Earlier versions</h2>
      <p>Voltwren keeps a copy each time you run or upload, and only when something changed. It ticks the ones that worked: they ran for 5 seconds with no errors, passed a check, or went on a board.</p>
      <button class="go" onClick={() => void backToWorking()}>Go back to the last version that worked</button>
      <button onClick={async () => { if (await save()) { await attempt('The version was not kept', () => core.historyKeep(slug, 'Kept by you')); void load(); } }}>Keep this version now</button>
      <ul class="plain">{all.map((h, i) => (
        <li key={h.id} class="row"><span><b>{time(h.time)}</b> {h.label.startsWith('Worked') && <span class="ok" aria-hidden="true">✓ </span>}{h.label}</span>
          {i > 0 && <button onClick={async () => {
            if (!(await ask({ title: `Go back to ${time(h.time)}?`, body: 'Your present version is kept first, so you can undo this.', yes: 'Go back', no: 'Cancel' }))) return;
            if (!(await save())) return;
            const p = await attempt('Voltwren could not go back', () => core.historyRestore(slug, h.id));
            if (p) { show(p); tab.value = 'history'; say('You are back at the earlier version.'); }
          }}>Go back</button>}
        </li>
      ))}</ul>
    </>
  );
}

function Photo({ slug, file }: { slug: string; file: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => void core.logPhoto(slug, file).then(setSrc, () => {}), [file]);
  return src ? <img src={src} alt="Photo for this log entry" /> : <p>Photo missing.</p>;
}
export function LogPanel() {
  const p = project.value!;
  const [log, setLog] = useState<Log | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => void core.logRead(p.slug).then(setLog, (e) => setError(sentence(e))), []);
  const add = async (photo: boolean) => {
    if (!(await save())) return;
    const r = await attempt('The entry was not saved', () => core.logAdd(p.slug, text, photo));
    if (r) { setLog(r); setText(''); finish('did-log'); }
  };
  return (
    <>
      <h2>Notes and invention log</h2>
      <label class="tick"><input type="checkbox" checked={p.meta.maybePatent} onChange={(e) => edit({ meta: { ...p.meta, maybePatent: e.currentTarget.checked } })} /> This might be an invention. Warn me before I share it.</label>
      <label>Your name, for the log<input value={settings.value.who} maxLength={100} onInput={(e) => change({ who: e.currentTarget.value })} /></label>
      <label>What did you do or work out?<textarea rows={4} value={text} onInput={(e) => setText(e.currentTarget.value)} /></label>
      <div class="row"><button class="go" disabled={!text.trim()} onClick={() => void add(false)}>Add to the log</button><button onClick={() => void add(true)}>Add with a photo…</button></div>
      <small>You can't change an entry later. If you got something wrong, add another entry that says so.</small>
      {error && <p class="bad">{error}</p>}
      {log && log.problems.length > 0 && <div class="warn danger"><b>The log doesn't match its fingerprints</b>{log.problems.map((x) => <p key={x}>{x}</p>)}</div>}
      {log && log.entries.length > 0 && (
        <>
          <div class="row"><button onClick={async () => { if (await attempt('The evidence pack was not saved', () => core.logExport(p.slug))) say('Evidence pack saved.'); }}>Save an evidence pack…</button>
            {log.problems.length === 0 && <span class="ok">All {log.entries.length} entries match their fingerprints.</span>}</div>
          <ol class="entries" reversed>{[...log.entries].reverse().map((e) => (
            <li key={e.n}><h3>{time(e.time)}{e.who && `, ${e.who}`}</h3>{e.text.split('\n').map((t, i) => <p key={i}>{t}</p>)}{e.photos.map((f) => <Photo key={f.file} slug={p.slug} file={f.file} />)}<small>Fingerprint {e.fingerprint.slice(0, 16)}</small></li>
          ))}</ol>
        </>
      )}
    </>
  );
}

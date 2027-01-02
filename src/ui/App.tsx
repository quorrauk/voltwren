import { useEffect, useRef } from 'preact/hooks';
import { asking, attempt, boardName, checkBoard, installUpdate, isDark, newer, page, plugged, project, readNotes, say, searching, show, swapColours, tell, toast, type Page } from '../state';
import { core } from '../bridge';
import { Badges } from './Badges';
import { CircuitsPage } from './Circuits';
import { HelpPage } from './Help';
import { ManualPage } from './Manual';
import { Guide } from './Guide';
import { Home } from './Home';
import { Lessons } from './Lessons';
import { Search } from './Search';
import { PartsDrawer } from './PartsDrawer';
import { SettingsPage } from './Settings';
import { Workspace } from './Workspace';

const PAGES: [Page, string][] = [['home', 'Home'], ['learn', 'Learn'], ['circuits', 'Circuits'], ['samples', 'Ready-made projects'], ['bugs', 'Fix the Bug'], ['parts', 'Parts drawer'], ['badges', 'Badges'], ['manual', 'Manual'], ['help', 'Help'], ['settings', 'Settings']];

export function App() {
  const p = page.value;
  return (
    <>
      {newer.value && !asking.value && !(plugged.value) && (
        <div class="plugged" role="status">
          <p><b>Voltwren {newer.value.version} is ready.</b> It closes and opens again. Your projects stay as they are.</p>
          <div class="row"><button class="go" onClick={() => void installUpdate()}>Update now</button>{newer.value.notes && <button onClick={() => void tell(`New in ${newer.value!.version}`, newer.value!.notes!.replace(/^#+ */gm, '').replace(/\*\*/g, ''))}>What's new</button>}<button onClick={() => (newer.value = null)}>Later</button></div>
        </div>
      )}
      {plugged.value && !asking.value && p !== 'guide' && (
        <div class="plugged" role="status">
          <p><b>Something was plugged in on {plugged.value.name}.</b> {plugged.value.likely ? `It looks like an ${boardName(plugged.value.likely)}.` : `Windows calls it "${plugged.value.label}".`}</p>
          <div class="row"><button class="go" onClick={() => void checkBoard(plugged.value!.name)}>Check it works</button><button onClick={() => (plugged.value = null)}>Not now</button></div>
        </div>
      )}
      {p === 'project' && project.value ? <Workspace /> : (
        <div class="shell">
          <nav class="side" aria-label="Main">
            <p class="brand">Voltwren</p>
            <FindButton />
            {PAGES.map(([id, name]) => <button key={id} aria-current={p === id ? 'page' : undefined} onClick={() => (page.value = id)}>{name}</button>)}
            {project.value && <button class="back" onClick={() => (page.value = 'project')}>Back to {project.value.meta.name}</button>}
            <ColourSwitch />
          </nav>
          <main>
            {p === 'learn' || p === 'samples' || p === 'bugs' ? <Lessons key={p} set={p === 'learn' ? 'learn' : p === 'samples' ? 'sample' : 'bug'} />
              : p === 'circuits' ? <CircuitsPage /> : p === 'parts' ? <PartsDrawer /> : p === 'badges' ? <Badges /> : p === 'manual' ? <ManualPage /> : p === 'help' ? <HelpPage /> : p === 'settings' ? <SettingsPage /> : p === 'guide' ? <Guide /> : <Home />}
          </main>
        </div>
      )}
      <AskBox />
      <Search />
      <p class="toast" role="status">{toast.value}</p>
    </>
  );
}

/** Opens the box that finds anything. */
export const FindButton = ({ small }: { small?: boolean }) => <button class="find" title="Ctrl+K" aria-label="Search everything" onClick={() => (searching.value = true)}>Search{!small && <kbd>Ctrl K</kbd>}</button>;

/** Swaps between light and dark. Settings can also follow Windows. */
export const ColourSwitch = ({ small }: { small?: boolean }) => { const name = isDark.value ? 'Light theme' : 'Dark theme'; return <button class="colours" aria-label={name} title={name} onClick={swapColours}><span aria-hidden="true">{isDark.value ? '☀' : '☾'}</span>{!small && ` ${name}`}</button>; };

function AskBox() {
  const a = asking.value;
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (a && !box.current!.open) box.current!.showModal();
    if (!a) box.current!.close();
  }, [a]);
  return (
    <dialog ref={box} aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); a?.answer(false); }}>
      {a && (
        <>
          <h2 id="ask-title">{a.title}</h2>
          {a.typed && <p>{a.typed}</p>}
          {a.typed ? <pre class="script">{a.body}</pre> : typeof a.body === 'string' ? a.body.split('\n\n').map((t, i) => <p key={i}>{t}</p>) : a.body}
          <div class="row end">
            {a.no && <button onClick={() => a.answer(false)}>{a.no}</button>}
            <button class={a.danger ? 'danger' : 'go'} autofocus={!a.danger} onClick={() => a.answer(true)}>{a.yes}</button>
          </div>
        </>
      )}
    </dialog>
  );
}

export async function openShared() {
  const p = await attempt('The project could not be opened', () => core.importShared());
  if (p) {
    show(p);
    readNotes(p);
    say('Opened as a new project. Read the code before you upload it.');
  }
}

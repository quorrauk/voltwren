import { useEffect, useRef, useState } from 'preact/hooks';
import { isWireless } from '../content/wireless';
import { core } from '../bridge';
import { BOARD_LIST, BOARDS, samePins } from '../model/boards';
import { mainFile } from '../model/types';
import {
  ask, attempt, backToWorking, boardLine, boardName, checkBoard, create, diagnose, edit, file, findings, findPorts, goTo, leave, lesson, messages, page, port, ports, printing, problems, project, run, running, save, say,
  status, stepping, stop, tab, twin, unsaved, upload, warnings, type Tab,
} from '../state';
import { ColourSwitch, FindButton } from './App';
import { AlongPanel } from './Along';
import { tutorialById } from '../content/course';
import { CoursePanel, CourseWatch } from './Course';
import { DoctorPanel } from './Doctor';
import { NotesPanel } from './Notes';
import { NOTES } from '../content/ready';
import { kicadNetlist } from '../model/kicad';
import { Bench } from './Bench';
import { Editor, explainWord, tidy } from './Editor';
import { HelpPanel } from './Help';
import { LessonPanel } from './Lessons';
import { HistoryPanel, LibrariesPanel, LogPanel } from './Panels';
import { SerialPane } from './Monitor';
import { Paper } from './Sheet';
import { canTalk, talks } from '../content/talk';
import { TalkPanel } from './Talk';
import { LightsPanel } from './Lights';
import { WirelessPanel } from './Wireless';
import { WiringPanel } from './Wiring';

export function Workspace() {
  const p = project.value!;
  const busy = running.value;
  useEffect(() => {
    void findPorts();
  }, []);
  const tabs: [Tab, string][] = [
    ...(lesson.value ? [['lesson', 'Lesson'] as [Tab, string]] : tutorialById(p.meta.lesson) ? [['lesson', 'Build it yourself'] as [Tab, string]] : []), ['bench', 'Bench'], ['wiring', 'Wiring'], ['along', 'Wire it up'],
    ...(tab.value === 'doctor' || findings.value ? [['doctor', 'Why isn\'t it working?'] as [Tab, string]] : []),
    ...(tab.value === 'lights' || p.wiring.parts.some((x) => x.kind === 'strip') ? [['lights', 'Lights'] as [Tab, string]] : []),
    ...(p.meta.lang === 'cpp' ? [['libraries', 'Libraries'] as [Tab, string]] : []), ...(canTalk(p.meta) && (tab.value === 'talk' || talks(p.files)) ? [['talk', 'Two boards'] as [Tab, string]] : []), ...(tab.value === 'wireless' || isWireless(p.files) ? [['wireless', 'Wireless'] as [Tab, string]] : []), ['notes', 'Notes'], ['history', 'History'], ['log', 'Log'], ['help', 'Help'],
  ];
  const wrong = warnings.value.filter((w) => w.level !== 'care').length;
  return (
    <div class="work">
      <CourseWatch />
      <header class="bar">
        <button title="Saves and closes this project" onClick={() => void leave()}>Home</button>
        <div class="title"><h1>{p.meta.name}</h1><small>{boardName(p.meta.board)}, {p.meta.lang === 'cpp' ? 'Arduino C++' : 'MicroPython'}. {unsaved.value ? 'Saving…' : 'Saved'}</small></div>
        {busy === 'no' ? <><button class="go" onClick={() => void run()}>Run</button><button title="Runs one line at a time, and shows what each name holds" onClick={() => void run(true)}>Step</button></> : <button class="go stop" onClick={stop}>{busy === 'running' ? 'Stop' : 'Cancel'}</button>}
        <button disabled={busy !== 'no' && busy !== 'running'} onClick={() => void upload()}>Upload</button>
        {ports.value.length > 0 && (
          <label class="port"><span class="sr">Board on</span>
            <select value={port.value ?? ''} onChange={(e) => (port.value = e.currentTarget.value)}>{ports.value.map((x) => <option key={x.name} value={x.name}>{x.name} {x.label}</option>)}</select>
          </label>
        )}
        <button disabled={busy !== 'no' && busy !== 'running'} onClick={() => void checkBoard(port.value)}>Check board</button>
        <button onClick={() => { tab.value = 'doctor'; void diagnose(); }} disabled={busy !== 'no' && busy !== 'running'}>Why isn't it working?</button>
        <FindButton small />
        <ColourSwitch small />
        <Menu />
        {twin.value && busy === 'no' && <p class="offer">Your board looks like an {boardName(twin.value)}. It takes the same code and wiring. <button onClick={() => edit({ meta: { ...p.meta, board: twin.value! } })}>Change this project to {boardName(twin.value)}</button></p>}
      </header>
      <p class={`status ${status.value.bad ? 'bad' : ''}`} role="status">{status.value.text}</p>
      <section class="code" aria-label="Code">
        <Files />
        <Editor />
        {problems.value.length > 0 && !stepping.value && (
          <ul class="problems" aria-label="Mistakes to fix">
            {problems.value.map((x, i) => (
              <li key={i}>
                <button onClick={() => { file.value = p.files[x.file] !== undefined ? x.file : file.value; goTo.value = { file: x.file, line: x.line, n: Math.random() }; }}><b>Line {x.line}{x.file !== mainFile(p.meta.lang) && ` of ${x.file}`}.</b> {x.say}</button>
                <details><summary>What the tool said</summary><code>{x.raw}</code></details>
              </li>
            ))}
            <li><button onClick={() => void backToWorking()}>Can't find it? Go back to the last version that worked</button></li>
          </ul>
        )}
      </section>
      <section class="panel">
        <div class="tabs" role="tablist" aria-label="Tools">
          {tabs.map(([id, name]) => (
            <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab.value === id} aria-controls="tab-body" tabIndex={tab.value === id ? 0 : -1} onClick={() => (tab.value = id)}
              onKeyDown={(e) => {
                const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (!step) return;
                const next = tabs[(tabs.findIndex(([x]) => x === id) + step + tabs.length) % tabs.length]![0];
                tab.value = next;
                document.getElementById(`tab-${next}`)?.focus();
              }}>{name}{id === 'wiring' && wrong > 0 && <span class="count" aria-label={`${wrong} to fix`}>{wrong}</span>}</button>
          ))}
        </div>
        <div id="tab-body" class="tab-body" role="tabpanel" aria-labelledby={`tab-${tab.value}`} tabIndex={0}>
          {tab.value === 'lesson' && lesson.value ? <LessonPanel /> : tab.value === 'lesson' && tutorialById(p.meta.lesson) ? <CoursePanel key={p.slug} /> : tab.value === 'wiring' ? <WiringPanel /> : tab.value === 'along' ? <AlongPanel key={p.slug} /> : tab.value === 'doctor' ? <DoctorPanel /> : tab.value === 'notes' ? <NotesPanel key={p.slug} /> : tab.value === 'libraries' ? <LibrariesPanel /> : tab.value === 'talk' ? <TalkPanel key={p.slug} /> : tab.value === 'lights' ? <LightsPanel key={p.slug} /> : tab.value === 'wireless' ? <WirelessPanel key={p.slug} /> : tab.value === 'history' ? <HistoryPanel key={p.slug} />
            : tab.value === 'log' ? <LogPanel key={p.slug} /> : tab.value === 'help' ? <HelpPanel /> : <Bench />}
        </div>
      </section>
      <Output />
      {printing.value && <Paper />}
    </div>
  );
}

function Files() {
  const p = project.value!;
  const main = mainFile(p.meta.lang);
  const names = Object.keys(p.files).filter((n) => n !== NOTES).sort((a, b) => (a === main ? -1 : b === main ? 1 : a.localeCompare(b)));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const ok = /^[A-Za-z_][\w-]{0,40}\.(ino|cpp|h|py|txt)$/.test(name) && !(name in p.files);
  return (
    <div class="files">
      {names.map((n) => <button key={n} aria-pressed={n === file.value} onClick={() => (file.value = n)}>{n}</button>)}
      {adding ? (
        <form onSubmit={(e) => { e.preventDefault(); if (!ok) return; edit({ files: { ...p.files, [name]: '' } }); file.value = name; setAdding(false); setName(''); }}>
          <input autofocus aria-label="New file name" placeholder={p.meta.lang === 'cpp' ? 'parts.h' : 'parts.py'} value={name} onInput={(e) => setName(e.currentTarget.value)} />
          <button disabled={!ok}>Add</button><button type="button" onClick={() => setAdding(false)}>Cancel</button>
        </form>
      ) : <button class="quiet" onClick={() => setAdding(true)}>Add file</button>}
      {file.value !== main && <button class="quiet" onClick={async () => {
        const gone = file.value;
        if (!(await ask({ title: `Remove ${gone}?`, body: 'You can get it back from the History tab.', yes: 'Remove', no: 'Keep' }))) return;
        await core.historyKeep(p.slug, `Before removing ${gone}`).catch(() => {});
        const { [gone]: _, ...rest } = project.value!.files;
        file.value = main;
        edit({ files: rest });
      }}>Remove this file</button>}
      <button class="explain" onClick={explainWord} title="F1">What does this do?</button>
    </div>
  );
}

const print = (what: 'code' | 'sheet') => {
  printing.value = what;
  requestAnimationFrame(() => { window.print(); printing.value = null; });
};

function Menu() {
  const box = useRef<HTMLDetailsElement>(null);
  const p = project.value!;
  const act = (f: () => unknown) => () => { box.current!.open = false; void f(); };
  return (
    <details class="menu" ref={box} onKeyDown={(e) => { if (e.key === 'Escape') box.current!.open = false; }}>
      <summary>More</summary>
      <div>
        <button onClick={act(async () => {
          await save();
          const w = await core.shareWarnings(p.slug);
          const text = [
            w.maybePatent ? 'You marked this as a possible invention. In most countries, showing it to people who haven\'t agreed to keep it secret can stop you getting a patent. Talk to a patent attorney first.' : '',
            w.secrets.length ? `These lines look like they hold a password or key: ${w.secrets.join('; ')}. Move them to Secrets first.` : '',
            'The file holds your code, wiring, parts and notes. Your log, saved readings and history stay here.',
          ].filter(Boolean).join('\n\n');
          const risky = w.maybePatent || w.secrets.length > 0;
          if (!(await ask({ title: 'Share this project', body: text, yes: risky ? 'Share anyway' : 'Save the file', no: 'Cancel', danger: risky }))) return;
          if (await attempt('The project was not shared', () => core.exportShared(p.slug))) say('Saved. Send that file to the other person.');
        })}>Share…</button>
        <button onClick={act(async () => {
          const s = await core.backupState();
          if (!s.ready || !s.folder) return void (page.value = 'settings');
          await save();
          const name = await attempt('The backup was not made', () => core.backupNow(p.slug));
          if (name) say(`Backed up and locked: ${name}`);
        })}>Back up now</button>
        {p.meta.lang === 'cpp' && BOARD_LIST.filter((b) => b !== p.meta.board).map((other) => <button key={other} onClick={act(async () => {
          const same = samePins(p.meta.board, other);
          if (await ask({ title: `Copy for ${boardName(other)}?`, body: `Voltwren makes a new project with the same code. ${same ? 'Your pins and wiring stay as they are.' : 'The two boards have different pins, so you must choose the pins again, in the code and in the wiring.'}`, yes: 'Make the copy', no: 'Cancel' })) {
            await create({ ...p.meta, name: `${p.meta.name.slice(0, 30)} (${boardName(other)})`.slice(0, 60), board: other, lesson: null }, { parts: p.wiring.parts.map((x) => ({ ...x, pins: same ? x.pins : {} })) }, p.files);
          }
        })}>Copy for {boardName(other)}…</button>)}
        {p.meta.lang === 'cpp' && <button onClick={act(tidy)}>Tidy the code</button>}
        {BOARDS[p.meta.board].family === 'esp32' && p.meta.lang === 'cpp' && <button onClick={act(() => (tab.value = 'wireless'))}>Upload over Wi-Fi…</button>}
        {canTalk(p.meta) && <button onClick={act(() => (tab.value = 'talk'))}>Two boards talking…</button>}
        <button onClick={act(() => (tab.value = 'lights'))}>Design a light show…</button>
        <button onClick={act(backToWorking)}>Go back to the last version that worked</button>
        <button onClick={act(() => print('sheet'))}>Print a build sheet…</button>
        <button onClick={act(async () => {
          const now = project.value!;
          if (!now.wiring.parts.length) return void (await ask({ title: 'Nothing to send yet', body: 'Add your parts on the Wiring tab first. Then Voltwren can tell KiCad what joins to what.', yes: 'OK' }));
          if (!(await ask({ title: 'Send to KiCad', body: 'Voltwren saves a file that tells KiCad which parts you have and which legs join. It doesn\'t place the parts or draw the tracks: that design is yours.\n\nIn KiCad, open the PCB editor, then File, Import, Netlist. Check each part\'s holes against your real part before you order a board.', yes: 'Save the file', no: 'Cancel' }))) return;
          if (await attempt('The KiCad file was not saved', () => core.exportKicad(now.slug, kicadNetlist(now)))) say('Saved. In KiCad\'s PCB editor, use File, Import, Netlist.');
        })}>Send to KiCad…</button>
        <button onClick={act(() => print('code'))}>Print the code…</button>
        <button onClick={act(() => attempt('PowerShell did not open', async () => { await save(); await core.openTerminal(p.slug); }))}>Open terminal here</button>
        <button onClick={act(() => (page.value = 'settings'))}>Settings</button>
        <button onClick={act(async () => {
          if (!(await ask({ title: `Move "${p.meta.name}" to the Recycle Bin?`, body: 'The whole project folder goes, with its log and history. You can get it back from the Recycle Bin.', yes: 'Move it', no: 'Keep it', danger: true }))) return;
          stop();
          await save();
          const ok = await attempt('The project was not deleted', async () => { await core.deleteProject(p.slug); return true; });
          if (ok) { unsaved.value = false; await leave(); }
        })}>Delete…</button>
      </div>
    </details>
  );
}

function Output() {
  const [which, setWhich] = useState<'serial' | 'messages'>('serial');
  const busy = running.value;
  useEffect(() => {
    if (busy === 'building' || busy === 'uploading') setWhich('messages');
    if (busy === 'running' || boardLine.value) setWhich('serial');
  }, [busy, boardLine.value]);
  const end = useRef<HTMLPreElement>(null);
  useEffect(() => { if (end.current) end.current.scrollTop = end.current.scrollHeight; }, [messages.value, which]);
  return (
    <section class="output" aria-label="Output">
      <div class="files">
        <button aria-pressed={which === 'serial'} onClick={() => setWhich('serial')}>Serial monitor</button>
        <button aria-pressed={which === 'messages'} onClick={() => setWhich('messages')}>Build messages</button>
      </div>
      {which === 'serial' ? <SerialPane /> : <pre class="log" ref={end} tabIndex={0}>{messages.value.join('\n') || 'Messages from building and uploading appear here.'}</pre>}
    </section>
  );
}

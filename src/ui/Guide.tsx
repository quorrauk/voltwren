import { useEffect, useState } from 'preact/hooks';
import { core, sentence, type BoardCheck } from '../bridge';
import { blankFiles, lessonById } from '../content';
import { BOARD_LIST, BOARDS } from '../model/boards';
import type { Board } from '../model/types';
import { boardName, change, create, diagnose, edit, findPorts, leave, messages, openLesson, page, plugged, port, ports, project, running, save, settings, status, tab, upload } from '../state';
import { Comfort } from './Comfort';
import { myBoard } from './Ready';

const STEPS = ['Make it comfortable', 'Choose your board', 'Plug it in', 'Make its light blink', 'Make it yours'];

/** From the box to a blinking light, one thing at a time. */
export function Guide() {
  const [at, setAt] = useState(0);
  const [board, setBoard] = useState<Board>(myBoard);
  const [seen, setSeen] = useState<BoardCheck | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [sent, setSent] = useState<'no' | 'slow' | 'fast'>('no');
  const own = (b: Board) => { setBoard(b); if (!settings.value.parts.includes(`board-${b}`)) change({ parts: [...settings.value.parts, `board-${b}`] }); };
  useEffect(() => { if (at === 2) { plugged.value = null; void findPorts(); } }, [at]);
  const look = async () => {
    setLooking(true); setTrouble(null);
    try {
      const c = await core.checkBoard(port.value);
      setSeen(c);
      if (c.port) port.value = c.port;
      if (c.board) own(c.board);
    } catch (e) { setTrouble(sentence(e)); }
    setLooking(false);
  };
  /** Makes the blink project once, then sends it. */
  const blink = async (fast: boolean) => {
    if (!project.value || project.value.meta.board !== board || project.value.meta.name !== 'My first blink') {
      await create({ name: 'My first blink', board, lang: 'cpp', libs: [], maybePatent: false, lesson: null }, { parts: [] }, blankFiles(board, 'cpp'), 'guide');
    }
    const p = project.value;
    if (!p) return;
    if (fast) { edit({ files: { ...p.files, 'main.ino': p.files['main.ino']!.replace(/delay\(\d+\)/g, 'delay(100)') } }); if (!(await save())) return; }
    const was = status.value;
    await upload();
    if (!status.value.bad && status.value !== was && /^Uploaded/.test(status.value.text)) setSent(fast ? 'fast' : 'slow');
  };
  const out = async (to: 'home' | 'samples') => { if (project.value) await leave(); if (!project.value) page.value = to; };
  const busy = running.value !== 'no', b = BOARDS[board];
  const lamp = board === 'uno' || board === 'unor4' ? 'the small light marked L' : board === 'esp32' ? 'the blue light, if your board has one' : board === 'xiao' ? 'the small orange light' : 'the small blue light';
  return (
    <div class="page guide">
      <h1>Your first blinking light</h1>
      <ol class="stages" aria-label="Steps">{STEPS.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} class={i < at ? 'gone' : ''}>{s}</li>)}</ol>
      <section class="card">
        <h2>{at + 1}. {STEPS[at]}</h2>
        {at === 0 && <><p>Change anything that makes this easier to read. You can change it again in Settings.</p><Comfort /></>}
        {at === 1 && (
          <>
            <p>Look at the name printed on your board.</p>
            <fieldset><legend class="sr">Board</legend>{BOARD_LIST.map((x) => <label key={x} class="tick"><input type="radio" name="my-board" checked={board === x} onChange={() => { setBoard(x); setSeen(null); }} /> <span>{boardName(x)} <small>{BOARDS[x].about}</small></span></label>)}</fieldset>
            <p>No board yet? That's fine. <button onClick={() => void out('home').then(() => openLesson(lessonById('learn-blink')!))}>Do it in the simulator</button></p>
          </>
        )}
        {at === 2 && (
          <>
            <ol><li>Take everything off the board. You only need the board and its USB cable.</li><li>Plug the cable into the board, then into this computer.</li><li>Press Find my board.</li></ol>
            <button class="go" disabled={looking || busy} onClick={() => void look()}>{looking ? 'Looking…' : 'Find my board'}</button>
            {ports.value.length > 0 && !seen && <p role="status">Windows can see something on {ports.value.map((x) => x.name).join(', ')}.</p>}
            {trouble && <p class="bad" role="alert">{trouble}</p>}
            {seen && <ul class="marks" aria-live="polite">{seen.steps.map((s) => <li key={s.step + s.say} class={s.ok ? 'ok' : 'bad'}>{s.ok ? '✓ ' : '✗ '}{s.say}</li>)}</ul>}
            {seen && !seen.board && <p>Try the top one that has a cross, then press Find my board again. A different cable fixes this more often than anything else.</p>}
          </>
        )}
        {at === 3 && (
          <>
            <p>Voltwren has written a short program that turns {lamp} on for half a second, then off for half a second.</p>
            <button class="go" disabled={busy} onClick={() => void blink(false)}>{busy ? 'Sending…' : sent === 'no' ? 'Put it on my board' : 'Send it again'}</button>
            <p>The first time takes a few minutes, while the tools for the {b.name} download. Later ones take seconds.</p>
            {(busy || status.value.bad) && <p class={status.value.bad ? 'bad' : ''} role="status">{status.value.text}</p>}
            {busy && messages.value.length > 0 && <code class="last-line">{messages.value.at(-1)!.slice(0, 120)}</code>}
            {sent !== 'no' && !busy && <p class="ok" role="status">Sent. Is {lamp} blinking?</p>}
            {(sent !== 'no' || status.value.bad) && !busy && project.value && <button onClick={() => { page.value = 'project'; tab.value = 'doctor'; void diagnose(); }}>No, help me find out why</button>}
          </>
        )}
        {at === 4 && (
          <>
            <p>Prove it is your program. Each <code>delay(500)</code> waits 500 thousandths of a second. Change both to 100, and it blinks five times as fast.</p>
            <button class="go" disabled={busy} onClick={() => void blink(true)}>{busy ? 'Sending…' : 'Change it and send it'}</button>
            {(busy || status.value.bad) && <p class={status.value.bad ? 'bad' : ''} role="status">{status.value.text}</p>}
            {sent === 'fast' && !busy && <><p class="ok" role="status">Done. You have programmed a real board.</p><div class="row"><button class="go" onClick={() => void out('samples')}>Pick something to build</button><button onClick={() => (page.value = 'project')}>Look at the code</button></div></>}
          </>
        )}
        <div class="row">
          {at > 0 && <button disabled={busy} onClick={() => setAt(at - 1)}>Back</button>}
          {at < 4 && <button class={at < 2 || (at === 2 && seen?.board) || (at === 3 && sent !== 'no') ? 'go' : ''} disabled={busy || looking} onClick={() => { if (at === 1) own(board); setAt(at + 1); }}>{at === 2 && !seen?.board ? 'Skip this check' : at === 3 ? (sent === 'no' ? 'Skip' : 'Yes, it blinks') : 'Next'}</button>}
        </div>
      </section>
      <p><button class="quiet" onClick={() => void out('home')}>Leave the guide</button></p>
    </div>
  );
}

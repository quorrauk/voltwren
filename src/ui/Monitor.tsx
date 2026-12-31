import { useEffect, useRef, useState } from 'preact/hooks';
import { core, sentence } from '../bridge';
import { SPEEDS } from '../model/code';
import { attempt, boardLine, closeLine, findPorts, heard, openLine, pickedSpeed, port, ports, running, say, serial, speed, status, typeIn } from '../state';


/** At the wrong speed, most letters come out as nonsense. */
const garbled = (t: string) => {
  const end = t.slice(-200);
  return end.length > 20 && end.split('\ufffd').length - 1 > end.length / 5;
};

export function SerialPane({ own = false }: { own?: boolean }) {
  const [paused, setPaused] = useState<string | null>(null);
  const baud = speed.value;
  const [line, setLine] = useState('');
  const box = useRef<HTMLPreElement>(null);
  const stick = useRef(true);
  const text = paused ?? serial.value;
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [text]);
  const live = running.value === 'running' || boardLine.value;
  return (
    <div class="serial">
      <div class="row">
        {!own && running.value !== 'running' && (
          boardLine.value ? <button onClick={() => void closeLine()}>Disconnect</button> : <button disabled={running.value !== 'no'} onClick={() => void openLine(baud)}>Listen to the board</button>
        )}
        {own && (boardLine.value ? <button onClick={() => void closeLine()}>Disconnect</button> : <button class="go" onClick={() => void openLine(baud)}>Connect</button>)}
        <label>Speed <select value={baud} onChange={(e) => { const b = Number(e.currentTarget.value); pickedSpeed.value = b; if (boardLine.value) void openLine(b); }}>{SPEEDS.map((b) => <option key={b}>{b}</option>)}</select></label>
        <button aria-pressed={paused !== null} onClick={() => setPaused(paused === null ? serial.value : null)}>{paused === null ? 'Pause' : 'Carry on'}</button>
        <button onClick={() => { serial.value = ''; if (paused !== null) setPaused(''); }}>Clear</button>
        <button disabled={!text} onClick={() => navigator.clipboard.writeText(text).then(() => say('Copied.'), () => say('Windows did not allow the copy.'))}>Copy all</button>
        {!own && running.value !== 'running' && <button onClick={async () => { await closeLine(); await attempt('The window did not open', core.monitorWindow); }}>Own window</button>}
      </div>
      {boardLine.value && garbled(text) && <p class="bad">This text is scrambled. The speed here must match the number in Serial.begin() in your program.</p>}
      <pre class="log" ref={box} tabIndex={0} aria-label="Serial monitor" onKeyDown={(e) => {
        // Ctrl+A picks this text, not the whole window.
        if (e.key.toLowerCase() !== 'a' || !(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        getSelection()?.selectAllChildren(e.currentTarget);
      }} onScroll={(e) => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40; }}>{text || 'What your program prints appears here.'}</pre>
      <form class="row" onSubmit={(e) => { e.preventDefault(); if (!live) return; typeIn(line); setLine(''); }}>
        <input aria-label="Type to your program" placeholder="Type to your program" value={line} maxLength={250} disabled={!live} onInput={(e) => setLine(e.currentTarget.value)} />
        <button disabled={!live}>Send</button>
      </form>
    </div>
  );
}

/** The serial monitor in a window of its own. */
export function MonitorWindow() {
  useEffect(() => void findPorts().catch((e) => heard(sentence(e))), []);
  return (
    <main class="own-monitor">
      <header class="row">
        <h1>Serial monitor</h1>
        <label>Board on <select value={port.value ?? ''} onFocus={() => void findPorts()} onChange={(e) => (port.value = e.currentTarget.value)}>{ports.value.map((x) => <option key={x.name} value={x.name}>{x.name} {x.label}</option>)}</select></label>
      </header>
      <p class={status.value.bad ? 'bad' : ''} role="status">{status.value.bad ? status.value.text : ''}</p>
      <SerialPane own />
    </main>
  );
}

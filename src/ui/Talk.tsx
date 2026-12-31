import { useEffect, useState } from 'preact/hooks';
import { core, type Listed } from '../bridge';
import { addTalk, canTalk, talks } from '../content/talk';
import { apart, makePair, partner, partnerBench, partnerOn, partnerPins, partnerShown, partnerStrain, partnerText, pickPartner, runBoth, sent, setPartnerBench } from '../partner';
import { attempt, boardName, edit, project, running, say, stop, tell } from '../state';
import { Cards, type Stage } from './Bench';

const OTHER: Stage = { board: () => partner.value!.meta.board, bench: partnerBench, pins: partnerPins, shown: partnerShown, strain: partnerStrain, on: () => partnerOn.value, set: setPartnerBench };

/** Runs this project and another one side by side, and carries their messages. */
export function TalkPanel() {
  const p = project.value!, other = partner.value;
  const [all, setAll] = useState<Listed[]>([]);
  useEffect(() => void core.listProjects().then(setAll, () => {}), [other]);
  const could = all.filter((x) => x.slug !== p.slug && canTalk(x.meta));
  const ready = talks(p.files), otherReady = !!other && talks(other.files);
  const busy = running.value !== 'no';
  return (
    <div class="talk">
      <h2>Two boards talking</h2>
      <p>Two ESP32 boards can send each other short messages by radio, with no Wi-Fi router. Try both boards here first, side by side.</p>
      {!ready && (
        <section class="sums-box">
          <p><b>New to this?</b> Make a pair that already works. Press the button on one board, and the light on the other comes on.</p>
          <button class="go" onClick={() => void makePair(p.meta.board, ['Bracelet', 'Necklace'])}>Make a bracelet and a necklace</button>
          <p>Or teach this project to talk. Voltwren adds a file called talk.h and two lines of code.</p>
          <button onClick={() => {
            const made = addTalk(p.files);
            if (!made) return void tell('Voltwren can\'t find where to put it', 'Your main.ino needs a plain setup() and loop().');
            edit({ files: made });
            say('Added. Use sendMessage("hello") to send, and look at got to see what arrived.');
          }}>Add it to this project</button>
        </section>
      )}
      {ready && (
        <>
          <div class="row">
            <label>The other board's project <select disabled={busy} value={other?.slug ?? ''} onChange={(e) => void pickPartner(e.currentTarget.value || null)}><option value="">Choose…</option>{could.map((x) => <option key={x.slug} value={x.slug}>{x.meta.name} ({boardName(x.meta.board)})</option>)}</select></label>
            {busy ? <button class="go stop" onClick={stop}>{partnerOn.value && running.value === 'running' ? 'Stop both' : 'Cancel'}</button> : <button class="go" disabled={!otherReady} onClick={() => void attempt('The boards did not start', runBoth)}>Run both</button>}
          </div>
          {!could.length && <p>There is no other ESP32 project yet. <button onClick={() => void makePair(p.meta.board, ['Bracelet', 'Necklace'])}>Make a bracelet and a necklace</button></p>}
          {other && !otherReady && <p class="bad">{other.meta.name} can't talk yet. Open it, then press Add it to this project in its Two boards tab.</p>}
          <label class="tick"><input type="checkbox" checked={apart.value} onChange={(e) => (apart.value = e.currentTarget.checked)} /> Move them too far apart to hear each other</label>
          <h3>Messages</h3>
          <ul class="messages-between" aria-live="polite">
            {sent.value.length ? sent.value.slice().reverse().map((m) => <li key={m.n} class={m.lost ? 'lost' : ''}><b>{m.from}{m.lost ? ' (lost)' : ''}:</b> {m.text}</li>) : <li>Nothing sent yet.</li>}
          </ul>
          <h3>This board: {p.meta.name}</h3>
          <Cards parts={p.wiring.parts} />
          {other && (
            <>
              <h3>Other board: {other.meta.name}</h3>
              <Cards stage={OTHER} parts={other.wiring.parts} />
              <details><summary>What {other.meta.name} prints</summary><pre class="script">{partnerText.value || 'Nothing yet.'}</pre></details>
            </>
          )}
          <details>
            <summary>On your real boards</summary>
            <ol>
              <li>Upload each project to its own board. Label the boards so you don't mix them up.</li>
              <li>Use the same name in startTalking on both.</li>
              <li>If both boards also join your Wi-Fi, they must join the same one.</li>
            </ol>
            <p>Messages can get lost, and people nearby could read them or send fake ones. Don't rely on this for anything that keeps someone safe.</p>
          </details>
        </>
      )}
    </div>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { core } from '../bridge';
import { addWireless, boardAddress, isWireless } from '../content/wireless';
import { attempt, edit, page, port, project, running, save, say, tell, upload, uploadWireless, wirelessAt } from '../state';

/** Setting up a board so that new code can reach it over Wi-Fi. */
export function WirelessPanel() {
  const p = project.value!;
  const [missing, setMissing] = useState<string[] | null>(null);
  const name = boardAddress(p.slug);
  const [to, setTo] = useState('');
  const look = () => attempt('The passwords could not be checked', async () => setMissing(await core.wirelessReady()));
  useEffect(() => void look(), []);
  const inCode = isWireless(p.files), busy = running.value !== 'no' && running.value !== 'running';
  const address = to || wirelessAt.value || `${name}.local`;
  return (
    <>
      <h2>Upload over Wi-Fi</h2>
      <p>Change the code in a finished prop without opening it. Do steps 1 to 3 once, before you close it up.</p>
      <ol class="setup">
        <li>
          <b>Your Wi-Fi's name and password.</b> {missing === null ? 'Checking…' : missing.length ? <>Still needed in Secrets: {missing.join(' and ')}. <button onClick={() => (page.value = 'settings')}>Open Settings</button></> : <span class="ok">Done</span>}
        </li>
        <li>
          <b>Two lines in your code.</b> {inCode ? <span class="ok">Done</span> : <button onClick={async () => {
            const files = addWireless(p.files, name);
            if (!files) return void tell('Voltwren can\'t add this by itself', 'It looks for an ordinary setup() and loop() in main.ino, and didn\'t find both.');
            await core.historyKeep(p.slug, 'Before adding wireless uploads').catch(() => {});
            edit({ files });
            say('Added. The two new lines are at the start of setup() and loop().');
          }}>Add them for me</button>}
        </li>
        <li>
          <b>One upload with the cable.</b> <button disabled={busy || !inCode || !!missing?.length} onClick={() => void upload()}>Upload{port.value ? ` to ${port.value}` : ''}</button> When the board joins your Wi-Fi, the serial monitor says "Wireless uploads are ready".
        </li>
      </ol>
      <h2>Send new code</h2>
      <form class="row" onSubmit={async (e) => { e.preventDefault(); if (await save()) void uploadWireless(address.trim()); }}>
        <label>Board's address <input value={address} maxLength={70} onInput={(e) => setTo(e.currentTarget.value)} /></label>
        <button class="go" disabled={busy || !inCode || !!missing?.length}>Upload over Wi-Fi</button>
      </form>
      <small>The board answers to {name}.local, or to the numbers the serial monitor showed. This computer must be on the same Wi-Fi. The first time, Windows may ask about Python and your network: allow private networks only.</small>
      <p>Keep those two lines in your code. If you send a program without them, the next upload needs the cable again. A program with long delays is slow to answer.</p>
      <p><b>For a prop you wear or that moves:</b> new code restarts the board. Take it off or hold it still first.</p>
      <small>Only an ESP32 can do this. Voltwren made a random password for it, so nobody else on your Wi-Fi can change your prop's code.</small>
    </>
  );
}

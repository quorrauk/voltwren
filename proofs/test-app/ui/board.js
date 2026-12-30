// The upload tab. It can only ask the core for the three things named here.
const $ = (id) => document.getElementById(id);

export function startBoardTab() {
  const core = window.__TAURI__?.core;
  const status = (text, bad = false) => { $('board-status').textContent = text; $('board-status').classList.toggle('bad', bad); };
  if (!core) { $('look').disabled = true; status('Uploading works only in the Windows app.'); return; }

  $('look').onclick = async () => {
    try {
      const ports = await core.invoke('list_ports');
      $('port').replaceChildren(...ports.map((p) => new Option(`${p.name}: ${p.label}`, p.name)));
      if (!ports.length) $('port').append(new Option('None found', ''));
      const known = ports.find((p) => p.board);
      if (known) { $('port').value = known.name; $('kind').value = known.board; }
      $('upload').disabled = !ports.length;
      status(ports.length ? 'Check the board type matches yours before you upload.'
        : 'No board found. Try another USB cable (some only charge), then look again.', !ports.length);
    } catch (e) { status(String(e), true); }
  };
  $('upload').onclick = async () => {
    const box = $('board-log'), lines = [];
    $('upload').disabled = $('look').disabled = true;
    status('Working. The first time takes several minutes.');
    const onLine = new core.Channel();
    onLine.onmessage = (l) => {
      lines.push(String(l)); lines.splice(0, lines.length - 1000);
      box.textContent = lines.join('\n'); box.scrollTop = box.scrollHeight;
    };
    try {
      status(await core.invoke('upload', { board: $('kind').value, port: $('port').value, onLine }));
    } catch (e) { status(String(e), true); }
    $('upload').disabled = $('look').disabled = false;
  };
}

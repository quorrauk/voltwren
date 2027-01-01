import { looks, type Finding } from '../model/doctor';
import { diagnose, file, findings, goTo, project, running, tab, upload } from '../state';

function Fix({ f }: { f: NonNullable<Finding['fix']> }) {
  return <button onClick={() => {
    if ('line' in f) { file.value = f.file; goTo.value = { file: f.file, line: f.line, n: Math.random() }; }
    else if (f.go === 'upload') void upload();
    else if (f.go !== 'speed') tab.value = f.go;
  }}>{f.label}</button>;
}

/** Goes through everything that can be wrong, easiest first. */
export function DoctorPanel() {
  const found = findings.value, busy = running.value !== 'no', p = project.value!;
  const first = found?.find((f) => f.ok === false);
  return (
    <div class="doctor">
      <h2>Why isn't it working?</h2>
      <p>Voltwren checks the cable, the board, your code and your wiring, in that order.</p>
      <div class="row">
        <button class="go" disabled={busy} onClick={() => void diagnose(true)}>{found?.length ? 'Check again' : 'Check my board and code'}</button>
        <button disabled={busy} onClick={() => void diagnose(false)}>I only use the simulator</button>
      </div>
      {found && (
        <div aria-live="polite">
          {!busy && first && <p class="verdict danger"><b>Start here.</b> {first.say} {found.filter((f) => f.ok === false).length > 1 && 'Then check again. One fix often clears the rest.'}</p>}
          <ul class="findings">{found.map((f, i) => <li key={i} class={f.ok === false ? 'wrong' : f.ok ? 'fine' : ''}><span aria-hidden="true">{f.ok === false ? '✗' : f.ok ? '✓' : '?'}</span><div><b>{f.what}<span class="sr">{f.ok === false ? ', needs fixing' : f.ok ? ', fine' : ', not sure'}</span></b> {f.say}</div>{f.fix && <Fix f={f.fix} />}</li>)}</ul>
          {busy && <p role="status">Checking…</p>}
        </div>
      )}
      {found && !busy && !first && (
        looks(p).length ? (
          <section>
            <h3>Now check what Voltwren can't see</h3>
            <ol class="looks">{looks(p).map((l) => <li key={l.do}><b>{l.do}</b><p><span class="ok">Good:</span> {l.good}</p><p>{l.bad}</p></li>)}</ol>
            <button onClick={() => (tab.value = 'along')}>Check my wires one at a time</button>
          </section>
        ) : <p>Still stuck? Press Step at the top to run one line at a time and see what each name holds.</p>
      )}
    </div>
  );
}

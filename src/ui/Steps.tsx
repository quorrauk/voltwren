import { mainFile } from '../model/types';
import { carryOn, nextLine, project, stepping } from '../state';

/** Shown above the bench while a program runs one line at a time. */
export function StepPanel() {
  const s = stepping.value, p = project.value!;
  if (!s) return null;
  const text = s.at && p.files[s.at.file]?.split('\n')[s.at.line - 1]?.trim();
  const was = new Map(s.before?.values);
  return (
    <section class="steps" aria-label="One line at a time">
      <div class="row">
        <button class="go" disabled={!s.waiting && !s.free} onClick={nextLine}>{s.free ? 'Pause here' : 'Next line'}</button>
        <button disabled={s.free} onClick={carryOn}>Carry on</button>
        <span role="status">{s.free ? 'Running at full speed.' : !s.at ? 'Getting to the first line…' : s.waiting ? `Waiting at line ${s.at.line}${s.at.file === mainFile(p.meta.lang) ? '' : ` of ${s.at.file}`}. It hasn't run yet.` : `Running line ${s.at.line}…`}</span>
      </div>
      {s.at && text && !s.free && <pre>{text}</pre>}
      {s.at && !s.free && (s.at.values.length ? (
        <table>
          <thead><tr><th>Name</th><th>Holds now</th><th>Before</th></tr></thead>
          <tbody>{s.at.values.map(([name, v]) => {
            const old = was.get(name), moved = old !== undefined && old !== v;
            return <tr key={name} class={moved ? 'moved' : ''}><td><code>{name}</code></td><td><code>{v}</code>{moved && <span class="sr"> (changed)</span>}</td><td>{moved && <code>{old}</code>}</td></tr>;
          })}</tbody>
        </table>
      ) : <p>No values to show yet.</p>)}
    </section>
  );
}

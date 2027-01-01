import { useState } from 'preact/hooks';
import { LESSONS } from '../content';
import type { Lesson } from '../content/types';
import { CourseList } from './Course';
import { ReadyMade } from './Ready';
import { kindOf } from '../model/parts';
import { boardName, checkWork, done, goTo, lesson, marks, openLesson, project, running } from '../state';
import { readLines } from '../content/types';
import { mainFile } from '../model/types';

const HEAD = {
  learn: ['Learn', 'Start with Hello, world, even if you have never written code.'],
  sample: ['Ready-made projects', 'Finished projects to run, build and change.'],
  bug: ['Fix the Bug', 'Each program has one wrong line. Find it, fix it, and press Check my work. Hints come one at a time.'],
} as const;

export function Lessons({ set }: { set: Lesson['set'] }) {
  const all = LESSONS.filter((l) => l.set === set);
  const got = all.filter((l) => done.value.has(l.id)).length;
  return (
    <div class="page">
      <h1>{HEAD[set][0]}</h1>
      <p class="lead">{HEAD[set][1]}</p>
      {set === 'learn' && <><CourseList /><h2>Lessons, explained line by line</h2><p>These have the code written already. Each one tells you what every new line does.</p></>}
      {set === 'sample' && <><ReadyMade /><h2>Explained line by line</h2><p>These say what each line does. Each is for one board.</p></>}
      <p>{got} of {all.length} finished.</p>
      {(['cpp', 'python'] as const).map((lang) => (
        <section key={lang}>
          <h2>{lang === 'cpp' ? 'Arduino C++ on an Uno (R3 or R4)' : 'MicroPython on an ESP32'}</h2>
          <ul class="list lessons">
            {all.filter((l) => l.lang === lang).map((l) => (
              <li key={l.id}>
                <button class="open" onClick={() => void openLesson(l)}>
                  <b>{l.title}</b>
                  <span class="wide">{l.intro}</span>
                  <span>{l.parts.length ? l.parts.map((p) => kindOf(p.kind).name).join(', ') : 'No parts needed'}</span>
                  {done.value.has(l.id) && <span class="ok">Finished</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The lesson beside the editor. */
export function LessonPanel() {
  const l = lesson.value!;
  return (
    <div class="lesson">
      <h2>{l.title}</h2>
      <p>{l.intro}</p>
      {l.bug ? <Bug key={l.id} l={l} /> : <Explain l={l} />}
      <div class="row">
        <button class="go" disabled={running.value !== 'no' && running.value !== 'running'} onClick={() => void checkWork()}>Check my work</button>
        <small>Voltwren runs your code, works the {boardName(l.board)}'s parts for you, and looks at what happens.</small>
      </div>
      {marks.value && (
        <ul class="marks" aria-live="polite">
          {marks.value.map((m) => <li key={m.say} class={m.ok ? 'ok' : 'bad'}>{m.ok ? '✓ ' : '✗ Not yet: '}{m.say}</li>)}
        </ul>
      )}
      {marks.value?.every((m) => m.ok) && l.bug && <div class="answer"><h3>What was wrong</h3><p>{l.bug.answer}</p></div>}
      {!l.bug && l.tryThis && <><h3>Now try this</h3><ul>{l.tryThis.map((t) => <li key={t}>{t}</li>)}</ul></>}
    </div>
  );
}

function Explain({ l }: { l: Lesson }) {
  const main = mainFile(project.value!.meta.lang);
  return (
    <ol class="lines" aria-label="The code, line by line">
      {readLines(l.code).map((x, i) => x.code.trim() && (
        <li key={i} value={i + 1}>
          <button title="Show this line in the editor" onClick={() => (goTo.value = { file: main, line: i + 1, n: Math.random() })}><code>{x.code}</code></button>
          {x.why && <p>{x.why}</p>}
        </li>
      ))}
    </ol>
  );
}

function Bug({ l }: { l: Lesson }) {
  const [shown, setShown] = useState(0);
  const b = l.bug!;
  const over = shown >= b.hints.length;
  return (
    <>
      <p><b>What goes wrong:</b> {b.symptom}</p>
      <ol class="hints" aria-live="polite">{b.hints.slice(0, shown).map((h) => <li key={h}>{h}</li>)}</ol>
      {shown > b.hints.length ? (
        <div class="answer"><h3>The answer</h3><p>{b.answer}</p><pre><code>{b.right}</code></pre></div>
      ) : (
        <button onClick={() => setShown(shown + 1)}>{over ? 'Show me the answer' : shown ? 'Another hint' : 'Give me a hint'}</button>
      )}
    </>
  );
}

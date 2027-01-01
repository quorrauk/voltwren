import { edit, project } from '../state';
import { NOTES } from '../content/ready';

/** Words that go with the project, to the person it is shared with too. */
export function NotesPanel() {
  const p = project.value!;
  return (
    <div class="notes">
      <h2>Notes</h2>
      <p>Write how it works, what you learned or what to try next. Anyone you share the project with sees these notes first. Private ideas belong in the Log tab, which is never shared.</p>
      <textarea aria-label="Notes" rows={16} maxLength={20_000} value={p.files[NOTES] ?? ''} placeholder="What does it do? How do you use it?" onInput={(e) => {
        const text = e.currentTarget.value, { [NOTES]: _, ...rest } = project.value!.files;
        edit({ files: text ? { ...rest, [NOTES]: text } : rest });
      }} />
    </div>
  );
}

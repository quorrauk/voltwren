import { autocompletion, closeBrackets, closeBracketsKeymap, completeAnyWord, completionKeymap, type CompletionContext } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab, toggleComment } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { bracketMatching, HighlightStyle, indentOnInput, indentRange, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { setDiagnostics } from '@codemirror/lint';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, hoverTooltip, keymap, lineNumbers } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { useEffect, useRef } from 'preact/hooks';
import { COMMANDS, commandFor } from '../content/commands';
import type { Lang } from '../model/types';
import { cursor, edit, explained, file, goTo, manualAt, nextLine, problems, project, run, save, stepping, stop, tab, upload } from '../state';

const colours = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.modifier, t.typeName, t.standard(t.typeName)], color: 'var(--code-key)', fontWeight: '700' },
  { tag: [t.string, t.character, t.special(t.string)], color: 'var(--code-text)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--code-number)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--code-note)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))], color: 'var(--code-call)' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--code-call)' },
]);
const look = EditorView.theme({
  '&': { height: '100%', color: 'var(--ink)', backgroundColor: 'var(--card)', fontSize: '0.95rem' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.6' },
  '.cm-gutters': { backgroundColor: 'var(--card)', color: 'var(--quiet)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--line-now)' },
  '.cm-cursor': { borderLeftColor: 'var(--ink)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--pick) !important' },
  '.cm-matchingBracket': { backgroundColor: 'var(--pick)', outline: '1px solid var(--go)' },
  '.cm-tooltip': { backgroundColor: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--edge)', borderRadius: '6px', fontFamily: 'var(--sans)', maxWidth: '26rem' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--go)', color: 'var(--on-go)' },
  '.cm-line.vw-here': { backgroundColor: 'var(--here)', boxShadow: 'inset 4px 0 0 var(--go)' },
  '.vw-tip': { padding: '8px 12px' },
  '.cm-panels': { backgroundColor: 'var(--paper)', color: 'var(--ink)' },
  '.cm-diagnostic': { padding: '6px 10px' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--bad) 2px', textUnderlineOffset: '3px' },
});

const wordAt = (s: EditorState, pos: number) => {
  const r = s.wordAt(pos);
  return r ? s.sliceDoc(r.from, r.to) : null;
};
const suggest = (lang: Lang) => (c: CompletionContext) => {
  const w = c.matchBefore(/\w+/);
  if (!w || (w.from === w.to && !c.explicit)) return null;
  return { from: w.from, options: COMMANDS.filter((x) => x.lang === lang).map((x) => ({ label: x.name, detail: x.use.split('\n')[0], info: x.what, boost: 1 })) };
};

/** Marks the line a program is waiting at. */
const setHere = StateEffect.define<number | null>();
const here = StateField.define({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const e of tr.effects) if (e.is(setHere)) return e.value && e.value <= tr.state.doc.lines ? Decoration.set([Decoration.line({ class: 'vw-here' }).range(tr.state.doc.line(e.value).from)]) : Decoration.none;
    return marks.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

let view: EditorView | null = null;
/** Explains the line at the cursor, and the word on it. */
export function explainWord() {
  const word = view && wordAt(view.state, view.state.selection.main.head);
  explained.value = word;
  manualAt.value = null;
  tab.value = 'help';
  return true;
}

/** Lines the code up again. Undo puts it back. */
export function tidy() {
  if (!view) return true;
  view.dispatch({ changes: indentRange(view.state, 0, view.state.doc.length), userEvent: 'indent' });
  const extra = [...view.state.doc.toString().matchAll(/[ \t]+$/gm)].map((m) => ({ from: m.index, to: m.index + m[0].length }));
  view.dispatch({ changes: extra, userEvent: 'delete' });
  return true;
}

export function Editor() {
  const holder = useRef<HTMLDivElement>(null);
  const name = file.value, p = project.value!;
  const lang: Lang = name.endsWith('.py') ? 'python' : 'cpp';
  const text = p.files[name] ?? '';

  useEffect(() => {
    // A shadow root lets the editor add its styles under the app's strict content policy.
    const root = holder.current!.shadowRoot ?? holder.current!.attachShadow({ mode: 'open' });
    const v = (view = new EditorView({
      parent: root, root,
      state: EditorState.create({
        doc: text,
        extensions: [
          lineNumbers(), highlightActiveLine(), highlightActiveLineGutter(), history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), highlightSelectionMatches(),
          lang === 'cpp' ? cpp() : name.endsWith('.py') ? python() : [],
          indentUnit.of(lang === 'cpp' ? '  ' : '    '), EditorState.tabSize.of(lang === 'cpp' ? 2 : 4),
          syntaxHighlighting(colours), look, here, EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': `Code: ${name}`, spellcheck: 'false' }),
          EditorState.languageData.of(() => [{ autocomplete: suggest(lang) }, { autocomplete: completeAnyWord }]), autocompletion(),
          hoverTooltip((vw, pos) => {
            const r = vw.state.wordAt(pos), c = r && commandFor(vw.state.sliceDoc(r.from, r.to), lang);
            if (!r || !c) return null;
            return { pos: r.from, end: r.to, above: true, create: () => {
              const dom = document.createElement('div');
              dom.className = 'vw-tip';
              dom.append(Object.assign(document.createElement('b'), { textContent: c.use }), document.createElement('br'), c.what);
              return { dom };
            } };
          }),
          keymap.of([
            { key: 'Ctrl-Enter', run: () => (void run(), true) }, { key: 'F10', run: () => (stepping.value ? nextLine() : void run(true), true) }, { key: 'Ctrl-Shift-Enter', run: () => (void upload(), true) },
            { key: 'Ctrl-s', run: () => (void save(), true) }, { key: 'F1', run: explainWord }, { key: 'Alt-Shift-f', run: tidy }, { key: 'Ctrl-/', run: toggleComment },
            ...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab,
          ]),
          EditorView.updateListener.of((u) => {
            if (u.selectionSet || u.docChanged || cursor.value?.file !== name) { const n = u.state.doc.lineAt(u.state.selection.main.head).number; if (cursor.value?.line !== n || cursor.value.file !== name) cursor.value = { file: name, line: n }; }
            if (!u.docChanged || !project.value) return;
            edit({ files: { ...project.value.files, [name]: u.state.doc.toString() } });
          }),
        ],
      }),
    }));
    return () => {
      v.destroy();
      if (view === v) view = null;
    };
  }, [name, p.slug]);

  // The project can change from outside: going back in history, for example.
  useEffect(() => {
    // Read the project afresh: someone typing fast may be ahead of the text this drawing was made from.
    const now = project.value?.files[name] ?? '';
    if (view && view.state.doc.toString() !== now) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: now } });
  }, [text]);

  const list = problems.value;
  useEffect(() => {
    if (!view) return;
    const doc = view.state.doc;
    const marks = list.filter((x) => x.file === name && x.line <= doc.lines).map((x) => {
      const l = doc.line(Math.max(1, x.line));
      return { from: l.from + (l.length - l.text.trimStart().length), to: l.to, severity: 'error' as const, message: x.say };
    });
    view.dispatch(setDiagnostics(view.state, marks));
  }, [list, name]);

  const at = stepping.value?.free ? null : stepping.value?.at, line = at?.file === name ? at.line : null;
  useEffect(() => {
    if (!view) return;
    const l = line && line <= view.state.doc.lines ? view.state.doc.line(line) : null;
    view.dispatch({ effects: [setHere.of(line), ...(l ? [EditorView.scrollIntoView(l.from, { y: 'nearest', yMargin: 60 })] : [])] });
  }, [line, name]);

  const go = goTo.value;
  useEffect(() => {
    if (!view || !go || go.file !== name) return;
    const l = view.state.doc.line(Math.min(Math.max(1, go.line), view.state.doc.lines));
    view.dispatch({ selection: { anchor: l.from, head: l.to }, effects: EditorView.scrollIntoView(l.from, { y: 'center' }) });
    view.focus();
  }, [go, name]);

  return <div class="editor" ref={holder} onKeyDown={(e) => { if (e.key === 'Escape') stop(); }} />;
}

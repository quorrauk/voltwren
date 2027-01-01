import { change, settings } from '../state';

/** The settings that make the screen easier to read. Settings and the first-run guide both use it. */
export function Comfort() {
  const s = settings.value;
  return (
    <>
      <label>Colours <select value={s.theme} onChange={(e) => change({ theme: e.currentTarget.value as 'auto' })}><option value="auto">Same as Windows</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <label class="slide"><span>Text size</span><input type="range" min={80} max={200} step={10} value={s.textSize} onChange={(e) => change({ textSize: Number(e.currentTarget.value) })} /><output>{s.textSize}%</output></label>
      <label class="tick"><input type="checkbox" checked={s.easyFont} onChange={(e) => change({ easyFont: e.currentTarget.checked })} /> Use OpenDyslexic, a font some people with dyslexia prefer</label>
      <label class="tick"><input type="checkbox" checked={s.roomy} onChange={(e) => change({ roomy: e.currentTarget.checked })} /> More space between lines, words and letters</label>
      <label class="tick"><input type="checkbox" checked={s.wirePatterns} onChange={(e) => change({ wirePatterns: e.currentTarget.checked })} /> Give each wire a line pattern as well as a colour</label>
      <label class="tick"><input type="checkbox" checked={s.lessMotion} onChange={(e) => change({ lessMotion: e.currentTarget.checked })} /> Less movement on screen</label>
      <small>The wire colours are ones that colour-blind people can tell apart.</small>
    </>
  );
}

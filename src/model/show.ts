// Light shows: a list of steps, each with a colour for every light, and the code that plays them.
export interface ShowStep {
  /** How long the step lasts, in ms. */
  ms: number;
  /** Fades from the step before, or jumps. */
  fade: boolean;
  /** One "rrggbb" for each light. */
  lights: string[];
}
export interface Show { pin: string; bright: number; steps: ShowStep[] }

export const MOST_LIGHTS = 60, MOST_STEPS = 60;
export const OFF = '000000';
export const SHOW_FILE = { cpp: 'lightshow.h', python: 'lightshow.py' } as const;
const MARK = 'Voltwren light show: ';

export const blankStep = (n: number, ms = 300): ShowStep => ({ ms, fade: false, lights: Array<string>(n).fill(OFF) });
export const newShow = (n: number, pin: string): Show => ({ pin, bright: 25, steps: [blankStep(n), blankStep(n)] });
/** Fits a show to a strip of another length. */
export const resize = (s: Show, n: number): Show => ({ ...s, steps: s.steps.map((x) => ({ ...x, lights: Array.from({ length: n }, (_, i) => x.lights[i] ?? OFF) })) });
export const moveAlong = (l: string[], by: number) => l.map((_, i) => l[(((i - by) % l.length) + l.length) % l.length]!);

const hex = (r: number, g: number, b: number) => [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
/** A colour from the wheel. `h` goes from 0 to 1 and round again. */
export function wheel(h: number): string {
  const f = (k: number) => { const x = (k + h * 6) % 6; return 255 * Math.max(0, Math.min(1, x < 3 ? Math.min(x, 4 - x) : 4 - x)); };
  return hex(f(2), f(0), f(4));
}
const mix = (a: string, b: string, t: number) => hex(...([0, 2, 4].map((i) => { const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); return x + (y - x) * t; }) as [number, number, number]));

/** Ready-made shows to start from, in the colour that is picked. */
export const PRESETS: { name: string; make: (n: number, c: string) => ShowStep[] }[] = [
  { name: 'Rainbow', make: (n) => Array.from({ length: 12 }, (_, k) => ({ ms: 200, fade: true, lights: Array.from({ length: n }, (_, i) => wheel((i / n + k / 12) % 1)) })) },
  { name: 'Chase', make: (n, c) => Array.from({ length: Math.min(n, MOST_STEPS) }, (_, k) => ({ ms: 80, fade: false, lights: Array.from({ length: n }, (_, i) => (i === k ? c : i === k - 1 ? mix(OFF, c, 0.3) : i === k - 2 ? mix(OFF, c, 0.08) : OFF)) })) },
  { name: 'Breathe', make: (n, c) => [{ ms: 1500, fade: true, lights: Array<string>(n).fill(c) }, { ms: 1500, fade: true, lights: Array<string>(n).fill(mix(OFF, c, 0.05)) }] },
  { name: 'Heartbeat', make: (n, c) => [[90, 1], [140, 0.15], [90, 0.8], [700, 0.05]].map(([ms, t]) => ({ ms: ms!, fade: true, lights: Array<string>(n).fill(mix(OFF, c, t!)) })) },
  { name: 'Fill up', make: (n, c) => [...Array.from({ length: Math.min(n, MOST_STEPS - 1) }, (_, k) => ({ ms: 100, fade: false, lights: Array.from({ length: n }, (_, i) => (i <= k ? c : OFF)) })), { ms: 500, fade: true, lights: Array<string>(n).fill(OFF) }] },
];

export const showLength = (s: Show) => s.steps.reduce((n, x) => n + x.ms, 0);
/** The colours at one moment, for the picture on the screen. The code does the same sum. */
export function lightsAt(s: Show, ms: number): string[] {
  let t = ms % Math.max(1, showLength(s));
  for (const [i, x] of s.steps.entries()) {
    if (t >= x.ms) { t -= x.ms; continue; }
    if (!x.fade) return x.lights;
    const was = s.steps.at(i - 1)!;
    return x.lights.map((c, k) => mix(was.lights[k]!, c, t / x.ms));
  }
  return s.steps[0]!.lights;
}

/** The design goes in the file as well, so it can be opened and changed again. */
const keep = (s: Show) => MARK + JSON.stringify(s);
export function openShow(text: string | undefined): Show | null {
  const line = text?.split('\n').find((l) => l.includes(MARK));
  if (!line) return null;
  try {
    const s = JSON.parse(line.slice(line.indexOf(MARK) + MARK.length)) as Show;
    const n = s.steps[0]!.lights.length;
    const ok = /^\w{1,4}$/.test(s.pin) && s.bright >= 1 && s.bright <= 100 && n >= 1 && n <= MOST_LIGHTS && s.steps.length <= MOST_STEPS
      && s.steps.every((x) => x.ms >= 10 && x.ms <= 60_000 && x.lights.length === n && x.lights.every((c) => /^[0-9a-f]{6}$/.test(c)));
    return ok ? { pin: s.pin, bright: s.bright, steps: s.steps.map((x) => ({ ms: x.ms, fade: !!x.fade, lights: x.lights })) } : null;
  } catch {
    return null;
  }
}

const table = (s: Show) => {
  const colours = [...new Set(s.steps.flatMap((x) => x.lights))];
  return { colours, rows: s.steps.map((x) => x.lights.map((c) => colours.indexOf(c))) };
};
const rgb = (c: string) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)).join(', ');

export function showCpp(s: Show): string {
  const { colours, rows } = table(s), n = s.steps[0]!.lights.length;
  const big = colours.length > 256;
  return `// lightshow.h: a light show made in Voltwren. Open the Lights tab to change it.
// ${keep(s)}
#pragma once
#include <Arduino.h>
#include <Adafruit_NeoPixel.h>

const int SHOW_PIN = ${s.pin};     // the strip's DIN wire
const int SHOW_LIGHTS = ${n};  // how many lights the strip has
const int SHOW_STEPS = ${s.steps.length};
const int SHOW_BRIGHT = ${Math.round(s.bright * 2.55)};  // 0 to 255

// PROGMEM keeps these lists with the program, because an Uno has little memory.
// Each colour once: red, green, blue.
const byte SHOW_COLOURS[][3] PROGMEM = {
${colours.map((c) => `  {${rgb(c)}},`).join('\n')}
};
// One row for each step: which colour each light has.
const ${big ? 'uint16_t' : 'byte'} SHOW_PICTURE[SHOW_STEPS][SHOW_LIGHTS] PROGMEM = {
${rows.map((r) => `  {${r.join(', ')}},`).join('\n')}
};
// How long each step lasts in milliseconds, and whether it fades in.
const uint16_t SHOW_TIME[SHOW_STEPS] PROGMEM = {${s.steps.map((x) => x.ms).join(', ')}};
const bool SHOW_FADE[SHOW_STEPS] PROGMEM = {${s.steps.map((x) => x.fade).join(', ')}};

Adafruit_NeoPixel showStrip(SHOW_LIGHTS, SHOW_PIN, NEO_GRB + NEO_KHZ800);

// One part (0 red, 1 green, 2 blue) of one light's colour in one step.
inline int showColour(int step, int light, int part) {
  int c = ${big ? 'pgm_read_word' : 'pgm_read_byte'}(&SHOW_PICTURE[step][light]);
  return pgm_read_byte(&SHOW_COLOURS[c][part]);
}

// Call this once, in setup().
inline void startShow() {
  showStrip.begin();
  showStrip.setBrightness(SHOW_BRIGHT);
  showStrip.show();
}

// Call this often, in loop(). It never waits, so the rest of your program keeps going.
inline void playShow() {
  static int step = 0;
  static unsigned long began = millis(), drawn = 0;
  static bool fresh = true;
  unsigned long now = millis();
  while (now - began >= pgm_read_word(&SHOW_TIME[step])) {  // time for the next step
    began += pgm_read_word(&SHOW_TIME[step]);
    step = (step + 1) % SHOW_STEPS;
    fresh = true;
  }
  bool fade = pgm_read_byte(&SHOW_FADE[step]);
  if (!fresh && (!fade || now - drawn < 20)) return;  // nothing new to draw yet
  int before = (step + SHOW_STEPS - 1) % SHOW_STEPS;
  float part = fade ? float(now - began) / pgm_read_word(&SHOW_TIME[step]) : 1;
  for (int light = 0; light < SHOW_LIGHTS; light++) {
    byte c[3];
    for (int i = 0; i < 3; i++) {
      int from = showColour(before, light, i), to = showColour(step, light, i);
      c[i] = from + (to - from) * part;
    }
    showStrip.setPixelColor(light, c[0], c[1], c[2]);
  }
  showStrip.show();
  fresh = false;
  drawn = now;
}
`;
}

export function showPython(s: Show): string {
  const { colours, rows } = table(s);
  return `# lightshow.py: a light show made in Voltwren. Open the Lights tab to change it.
# ${keep(s)}
import time
from machine import Pin
from neopixel import NeoPixel

BRIGHT = ${s.bright}  # percent
# Each colour once: red, green, blue.
COLOURS = (
${colours.map((c) => `    (${rgb(c)}),`).join('\n')}
)
# One row for each step: which colour each light has.
PICTURE = (
${rows.map((r) => `    (${r.join(', ')},),`).join('\n')}
)
TIME = (${s.steps.map((x) => x.ms).join(', ')},)  # how long each step lasts, in milliseconds
FADE = (${s.steps.map((x) => (x.fade ? 'True' : 'False')).join(', ')},)

strip = NeoPixel(Pin(${s.pin}), len(PICTURE[0]))
_step = 0
_began = time.ticks_ms()
_drawn = 0
_fresh = True


def play_show():
    """Call this often in your main loop. It never waits."""
    global _step, _began, _drawn, _fresh
    now = time.ticks_ms()
    while time.ticks_diff(now, _began) >= TIME[_step]:  # time for the next step
        _began = time.ticks_add(_began, TIME[_step])
        _step = (_step + 1) % len(PICTURE)
        _fresh = True
    if not _fresh and (not FADE[_step] or time.ticks_diff(now, _drawn) < 20):
        return  # nothing new to draw yet
    part = time.ticks_diff(now, _began) / TIME[_step] if FADE[_step] else 1
    for light in range(len(strip)):
        a = COLOURS[PICTURE[_step - 1][light]]
        b = COLOURS[PICTURE[_step][light]]
        strip[light] = tuple(int((x + (y - x) * part) * BRIGHT / 100) for x, y in zip(a, b))
    strip.write()
    _fresh = False
    _drawn = now
`;
}

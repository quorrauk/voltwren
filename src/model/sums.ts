// The sums behind the wiring: volts, milliamps and what is too much. Each answer keeps its working, so the screen can show it.
import { BOARDS } from './boards';
import { drawOf, kindOf, lightsOn } from './parts';
import type { Board, Part } from './types';

/** Volts an LED keeps for itself. It depends on the colour, and a little on the maker. */
export const LED_VOLTS: Record<string, number> = { red: 2, orange: 2, yellow: 2.1, green: 2.2, blue: 3, white: 3 };
/** What an ordinary 5 mm LED can take all day, and roughly where it dies quickly, in mA. */
export const LED_MOST = 20, LED_BURNS = 40;
/** Milliamps one pin should give, and the most it can take before harm. */
export const PIN_LIMIT: Record<Board, { fine: number; most: number }> = {
  uno: { fine: 20, most: 40 }, unor4: { fine: 8, most: 8 }, esp32: { fine: 20, most: 40 }, xiao: { fine: 20, most: 40 }, c3: { fine: 20, most: 40 },
};
/** Ohms inside the pin itself. All that holds the current back when there is no resistor. About right, not exact. */
const PIN_OHMS = 30;
/** Resistors that kits have in them. */
export const RESISTORS = [47, 100, 150, 220, 330, 470, 1000, 2200, 4700, 10000];
export const ohmsText = (r: number) => (r >= 1000 ? `${r / 1000} kΩ` : `${r} Ω`);

/** The resistor in line with an LED, or 0 for none. */
export function ledOhms(p: Part): number {
  if (p.options?.resistor === 'no') return 0;
  const r = Number(p.options?.ohms ?? 220);
  return Number.isFinite(r) && r >= 1 && r <= 1e6 ? r : 220;
}
export const ledVolts = (p: Part) => LED_VOLTS[p.options?.colour ?? 'red'] ?? 2;
/** Milliamps through an LED while its pin is on. */
export function ledMilliamps(p: Part, board: Board): number {
  const left = BOARDS[board].volts - ledVolts(p);
  return left <= 0 ? 0 : (left / (ledOhms(p) || PIN_OHMS)) * 1000;
}
/** The smallest ordinary resistor that keeps an LED and its pin inside their limits. */
export function goodOhms(p: Part, board: Board): number {
  const least = ((BOARDS[board].volts - ledVolts(p)) / Math.min(LED_MOST, PIN_LIMIT[board].fine)) * 1000;
  return RESISTORS.find((r) => r >= least && r >= 100) ?? RESISTORS.at(-1)!;
}

export interface Sum {
  /** What this line works out, in words. */
  what: string;
  /** The sum itself, such as "5 V − 2 V". */
  sum?: string;
  answer: string;
}
export interface Sums { lines: Sum[]; verdict: { level: 'ok' | 'care' | 'danger'; text: string }; note?: string }

/** Two or three figures, with no zeros on the end. */
const n = (x: number) => String(Number(x.toPrecision(x >= 100 ? 3 : 2)));
const v = (x: number) => String(Math.round(x * 100) / 100);

/** The working for one part, or null when there is nothing useful to work out. `now` is what the bench shows. */
export function sumsFor(p: Part, board: Board, now: { duty?: number; value?: number } = {}): Sums | null {
  const b = BOARDS[board], V = b.volts, pin = p.pins.signal || '?';
  if (p.kind === 'led') return ledSums(p, board, now.duty);
  if (p.kind === 'button') {
    const mA = (V / 35_000) * 1000;
    return {
      lines: [
        { what: 'Not pressed: the pull-up inside the board holds the pin at', answer: `${v(V)} V, so it reads HIGH` },
        { what: 'Pressed: the button joins the pin to GND, so it sits at', answer: '0 V, so it reads LOW' },
        { what: 'Current while pressed: volts ÷ the pull-up\'s ohms (about 35 kΩ)', sum: `${v(V)} V ÷ 35,000 Ω`, answer: `${n(mA)} mA` },
      ],
      verdict: { level: 'ok', text: 'That is next to nothing, so the button needs no resistor when the code says INPUT_PULLUP.' },
    };
  }
  if (p.kind === 'dial') {
    const turn = now.value ?? 50, at = (V * turn) / 100;
    return {
      lines: [
        { what: 'The dial splits the supply. The middle leg gets the share you have turned it to', sum: `${v(V)} V × ${turn}%`, answer: `${v(at)} V` },
        { what: `The pin turns 0 to ${v(V)} V into 0 to ${b.adcMax}`, sum: `${v(at)} V ÷ ${v(V)} V × ${b.adcMax}`, answer: `about ${Math.round((at / V) * b.adcMax)}` },
        { what: 'Current through a 10 kΩ dial: volts ÷ ohms', sum: `${v(V)} V ÷ 10,000 Ω`, answer: `${n(V / 10)} mA` },
      ],
      verdict: { level: 'ok', text: 'That is a small current, so it is safe to leave on.' },
    };
  }
  if (p.kind === 'temperature') {
    const t = now.value ?? 21, volts = 0.5 + t / 100;
    return {
      lines: [
        { what: 'The sensor gives 0.5 V at 0 °C, and 0.01 V more for each degree', sum: `0.5 V + ${t} × 0.01 V`, answer: `${v(volts)} V` },
        { what: `The pin turns 0 to ${v(V)} V into 0 to ${b.adcMax}`, sum: `${v(volts)} V ÷ ${v(V)} V × ${b.adcMax}`, answer: `about ${Math.round((volts / V) * b.adcMax)}` },
      ],
      verdict: { level: 'ok', text: 'To get degrees back in your code: (volts − 0.5) × 100.' },
    };
  }
  if (p.kind === 'strip') {
    const lights = lightsOn(p), most = lights * 60;
    return {
      lines: [
        { what: 'One light at full white: red, green and blue take 20 mA each', sum: '3 × 20 mA', answer: '60 mA' },
        { what: 'The whole strip at full white', sum: `${lights} × 60 mA`, answer: `${n(most)} mA${most >= 1000 ? `, which is ${n(most / 1000)} A` : ''}` },
        { what: 'Power at full white: volts × amps', sum: `5 V × ${n(most / 1000)} A`, answer: `${n((5 * most) / 1000)} W` },
      ],
      verdict: most > 500 ? { level: 'care', text: 'A USB socket gives about 500 mA. Keep the strip dim, or give it its own 5 V supply.' } : { level: 'ok', text: 'A USB socket gives about 500 mA, so this fits.' },
    };
  }
  if (p.kind === 'servo') {
    return {
      lines: [{ what: 'Power while it moves freely: volts × amps', sum: '5 V × 0.15 A', answer: '0.75 W' }],
      verdict: { level: 'care', text: 'A small servo that is stuck can pull 600 mA or more. That can restart the board, so don\'t hold the arm still.' },
      note: `Power comes from the 5V pin. Pin ${pin} only sends the signal.`,
    };
  }
  return null;
}

function ledSums(p: Part, board: Board, duty?: number): Sums {
  const V = BOARDS[board].volts, f = ledVolts(p), r = ledOhms(p), left = V - f, mA = ledMilliamps(p, board), colour = p.options?.colour ?? 'red';
  const lines: Sum[] = [
    { what: `Pin ${p.pins.signal || '?'} gives, when it is on`, answer: `${v(V)} V` },
    { what: `A ${colour} LED keeps about`, answer: `${v(f)} V` },
    { what: r ? 'The resistor gets what is left' : 'What is left has nothing to use it up', sum: `${v(V)} V − ${v(f)} V`, answer: `${v(left)} V` },
  ];
  if (r) lines.push({ what: 'Current: volts across the resistor ÷ its ohms (I = V ÷ R)', sum: `${v(left)} V ÷ ${r} Ω`, answer: `${n(left / r)} A, which is ${n(mA)} mA` });
  else lines.push({ what: `Current: only the pin itself, about ${PIN_OHMS} Ω, holds it back`, sum: `${v(left)} V ÷ ${PIN_OHMS} Ω`, answer: `about ${n(mA)} mA` });
  if (r) lines.push({ what: 'Heat in the resistor: volts × current (P = V × I)', sum: `${v(left)} V × ${n(mA)} mA`, answer: `${n(left * mA)} mW` });
  if (duty !== undefined && duty > 0.02 && duty < 0.98) lines.push({ what: `Your code has it on ${Math.round(duty * 100)}% of the time, so on average`, sum: `${n(mA)} mA × ${Math.round(duty * 100)}%`, answer: `${n(mA * duty)} mA` });
  return { lines, verdict: ledVerdict(p, board), note: 'The LED\'s volts change a little from one maker to the next, so your meter may read slightly differently.' };
}

export function ledVerdict(p: Part, board: Board): Sums['verdict'] {
  const mA = ledMilliamps(p, board), { fine, most } = PIN_LIMIT[board], good = ohmsText(goodOhms(p, board));
  if (BOARDS[board].volts - ledVolts(p) < 0.5) return { level: 'care', text: `This LED needs nearly all of the pin's ${BOARDS[board].volts} V, so it will be dim. A red or yellow one is brighter on this board.` };
  if (mA > LED_BURNS) return { level: 'danger', text: `Far too much. The LED would burn out, and the pin could go with it. Use ${good}.` };
  if (mA > most * 1.05) {
    const text = `${mA <= LED_MOST * 1.05 ? 'The LED can take it, but the' : 'The'} limit for one pin of the ${BOARDS[board].name} is ${most} mA. Use ${good} to stay inside it.`;
    return { level: mA <= LED_MOST * 1.05 ? 'care' : 'danger', text };
  }
  if (mA > Math.min(LED_MOST, fine) * 1.05) return { level: 'care', text: `More than the ${Math.min(LED_MOST, fine)} mA the LED is made for. It would run hot and not last. Use ${good}.` };
  if (mA < 1) return { level: 'care', text: `Safe, but very dim. ${good} would make it brighter.` };
  return { level: 'ok', text: `Safe. An ordinary LED takes up to ${LED_MOST} mA, and this pin gives up to ${fine} mA.` };
}

/** What a simulated program does to the parts that real ones would not survive. */
export interface Strain { part: string; level: 'hot' | 'burnt'; text: string }

/** `duty` gives the share of the time each part's pin is on. */
export function strains(parts: Part[], board: Board, duty: (p: Part) => number): Strain[] {
  const out: Strain[] = [], onPin = new Map<string, { mA: number; parts: Part[] }>();
  let all = 0;
  for (const p of parts) {
    if (p.kind !== 'led' || !p.pins.signal) continue;
    const share = duty(p);
    if (share <= 0) continue;
    const mA = ledMilliamps(p, board), good = ohmsText(goodOhms(p, board));
    all += mA;
    const q = onPin.get(p.pins.signal) ?? { mA: 0, parts: [] };
    q.mA += mA;
    q.parts.push(p);
    onPin.set(p.pins.signal, q);
    // Switching fast doesn't save it: each pulse is still too big.
    if (mA > LED_BURNS) out.push({ part: p.id, level: 'burnt', text: `${p.name} burnt out: about ${n(mA)} mA went through it, and it can take ${LED_MOST} mA. ${ledOhms(p) ? `Swap its ${ohmsText(ledOhms(p))} resistor for ${good}.` : `Put a ${good} resistor in line with it.`}` });
    else if (mA > LED_MOST * 1.05) out.push({ part: p.id, level: 'hot', text: `${p.name} is running hot: ${n(mA)} mA, and it is made for ${LED_MOST} mA. Use ${good}.` });
  }
  const { most } = PIN_LIMIT[board];
  for (const [pin, q] of onPin) {
    if (q.parts.length > 1 && q.mA > most * 1.05) out.push({ part: q.parts[0]!.id, level: 'hot', text: `Pin ${pin} is giving ${n(q.mA)} mA to ${q.parts.length} LEDs. It can give ${most} mA. Put each LED on its own pin.` });
  }
  if (board === 'uno' && all > 200) out.push({ part: '', level: 'hot', text: `Your LEDs are taking ${n(all)} mA between them. An Uno's chip can give 200 mA in all. Use bigger resistors, or light fewer at once.` });
  return out;
}

/** One line for each part, for the build sheet. */
export const powerLine = (p: Part, board: Board) => (p.kind === 'led' ? `${n(ledMilliamps(p, board))} mA` : kindOf(p.kind).draws || p.kind === 'strip' ? `about ${drawOf(p)} mA` : '');

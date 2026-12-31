// The other board, when two boards talk in the simulator.
import { effect, signal, untracked } from '@preact/signals';
import { core, sentence } from './bridge';
import { asInput, pairProject, takeMessages } from './content/talk';
import { strains, type Strain } from './model/sums';
import type { Board, Project } from './model/types';
import { startEsp32, type Engine } from './sim/engines';
import { DARK, type Pins, type Shown } from './sim/types';
import { partDoing, standInPins, startValue, toInputs, type Bench } from './sim/world';
import { attempt, build, create, link, problems, project, pushIn, run, running, save, status, tab } from './state';

export interface Sent { n: number; from: string; text: string; lost: boolean }

export const partner = signal<Project | null>(null);
export const partnerOn = signal(false);
export const partnerBench = signal<Bench>({});
export const partnerPins = signal<Pins>({});
export const partnerShown = signal<Shown>(DARK);
export const partnerStrain = signal<Strain[]>([]);
export const partnerText = signal('');
/** Messages between the boards, newest last. */
export const sent = signal<Sent[]>([]);
/** True while the boards are too far apart to hear each other. */
export const apart = signal(false);

let engine: Engine | null = null, starting = false, count = 0;
const inputs = () => toInputs(partner.value!.wiring.parts, partnerBench.value, partner.value!.meta.board);
export function setPartnerBench(id: string, value: number) {
  partnerBench.value = { ...partnerBench.value, [id]: value };
  engine?.set(inputs());
}

/** Takes the messages out of one board's text and gives them to the other board. */
const carry = (from: () => string, to: (text: string) => void) => {
  let rest = '';
  return (text: string) => {
    const got = takeMessages(rest + text);
    rest = got.rest;
    for (const m of got.messages) {
      const lost = apart.value;
      sent.value = [...sent.value.slice(-49), { n: ++count, from: from(), text: m.slice(m.indexOf('|') + 1), lost }];
      if (!lost) to(asInput(m));
    }
    return got.text;
  };
};

export function stopPartner() {
  link.filter = null;
  const e = engine;
  engine = null;
  partnerOn.value = false;
  e?.stop();
}
export async function pickPartner(slug: string | null) {
  stopPartner();
  partner.value = slug ? (await attempt('The other project could not be opened', () => core.openProject(slug))) ?? null : null;
  partnerText.value = '';
  sent.value = [];
}

/** Builds both programs, then starts both boards with the messages joined up. */
export async function runBoth() {
  const mine = project.value;
  if (!mine || !partner.value || running.value !== 'no') return;
  stopPartner();
  starting = true;
  let first = true;
  try {
    if (!(await save())) return;
    // The other project may have changed since it was picked.
    const other = await core.openProject(partner.value.slug);
    partner.value = other;
    partnerBench.value = Object.fromEntries(other.wiring.parts.map((x) => [x.id, startValue(x)]));
    partnerText.value = '';
    partnerStrain.value = [];
    sent.value = [];
    running.value = 'building';
    status.value = { text: `Building ${other.meta.name}…` };
    const standIn = standInPins(other.meta.board, other.wiring.parts);
    const built = await build(other, standIn);
    if (built !== 'ready' || running.value !== 'building') {
      // The mistakes are in the other project, so their line numbers mean nothing here.
      problems.value = [];
      if (built !== 'ready') status.value = { text: `${other.meta.name} did not build. Open that project and press Run to see why.`, bad: true };
      return;
    }
    const hear = carry(() => other.meta.name, pushIn);
    await new Promise<void>((ok, no) => {
      const e = startEsp32(other.slug, standIn, inputs(), {
        started: ok,
        state: (p, d) => {
          partnerPins.value = p;
          partnerShown.value = d;
          const burnt = partnerStrain.value.filter((s) => s.level === 'burnt');
          const left = other.wiring.parts.filter((x) => !burnt.some((s) => s.part === x.id));
          partnerStrain.value = [...burnt, ...strains(left, other.meta.board, (x) => partDoing(x, p, other.meta.board).bright ?? 0)];
        },
        text: (t) => (partnerText.value = (partnerText.value + hear(t)).slice(-5000)),
        at: () => {},
        ended: (why) => {
          if (engine === e) stopPartner();
          if (why) no(new Error(why));
        },
      }, null, true);
      engine = e;
    });
    partnerOn.value = true;
    link.filter = carry(() => mine.meta.name, (t) => engine?.type(t));
    running.value = 'no';
    first = false;
    await run();
  } catch (e) {
    status.value = { text: sentence(e), bad: true };
  } finally {
    starting = false;
    if (first && running.value === 'building') running.value = 'no';
    if (running.value === 'no') stopPartner();
  }
}
// Both boards stop together.
effect(() => {
  if (running.value === 'no' && !starting && engine) stopPartner();
});
// Another project has another partner.
let here: string | undefined;
effect(() => {
  const now = project.value?.slug;
  if (now === here) return;
  here = now;
  untracked(() => void pickPartner(null));
});

/** Makes two projects that already talk to each other, and opens the first. */
export async function makePair(board: Board, names: [string, string]) {
  const second = pairProject(names[1], board);
  const other = await attempt('The projects were not made', () => core.createProject(second.meta, second.wiring, second.files));
  if (!other) return;
  const first = pairProject(names[0], board);
  await create(first.meta, first.wiring, first.files);
  await pickPartner(other.slug);
  tab.value = 'talk';
}

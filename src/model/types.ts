export type Board = 'uno' | 'unor4' | 'esp32' | 'xiao' | 'c3';
export type Lang = 'cpp' | 'python';

/** Matches the core's `Meta`. The core refuses a project with any other setting in it. */
export interface Meta {
  name: string;
  board: Board;
  lang: Lang;
  libs: string[];
  maybePatent: boolean;
  lesson: string | null;
}

/** One part on the bench. `pins` maps a part's own terminal to a board pin, such as { signal: "A0" }. */
export interface Part {
  id: string;
  kind: string;
  name: string;
  pins: Record<string, string>;
  /** Choices such as the colour of a light, or "3.3 V version". */
  options?: Record<string, string>;
}
export interface Wiring {
  parts: Part[];
}

export interface Project {
  slug: string;
  meta: Meta;
  wiring: Wiring;
  files: Record<string, string>;
}

export const mainFile = (lang: Lang) => (lang === 'cpp' ? 'main.ino' : 'main.py');

/** "temp:21.5,dial:1200" becomes { temp: 21.5, dial: 1200 }. Anything else gives null. */
export function parseReadings(line: string): Record<string, number> | null {
  if (line.length > 500) return null;
  const found: Record<string, number> = Object.create(null);
  for (const bit of line.trim().split(',')) {
    const m = /^\s*([A-Za-z_][\w ]{0,23}):\s*(-?\d+(?:\.\d+)?)\s*$/.exec(bit);
    if (!m) return null;
    found[m[1]!.trim()] = Number(m[2]);
  }
  return found;
}

export const MAX_SERIES = 6;
const KEEP = 20_000;

/** Readings over time: one row of seconds, then one row for each name. */
export class Readings {
  names: string[] = [];
  data: (number | null)[][] = [[]];

  add(seconds: number, line: string): boolean {
    const r = parseReadings(line);
    if (!r) return false;
    for (const n of Object.keys(r)) {
      if (!this.names.includes(n) && this.names.length < MAX_SERIES) {
        this.names.push(n);
        this.data.push(this.data[0]!.map(() => null));
      }
    }
    this.data[0]!.push(seconds);
    this.names.forEach((n, i) => this.data[i + 1]!.push(r[n] ?? null));
    if (this.data[0]!.length > KEEP) this.data.forEach((d) => d.splice(0, KEEP / 10));
    return true;
  }

  csv(): string {
    const rows = this.data[0]!.map((t, i) => [t!.toFixed(3), ...this.names.map((_, n) => this.data[n + 1]![i] ?? '')].join(','));
    return ['seconds,' + this.names.join(','), ...rows].join('\r\n') + '\r\n';
  }

  static fromCsv(text: string): Readings {
    const [head = '', ...rows] = text.trim().split(/\r?\n/);
    const r = new Readings();
    r.names = head.split(',').slice(1, MAX_SERIES + 1).map((s) => s.slice(0, 24));
    r.data = [[], ...r.names.map(() => [])];
    for (const row of rows.slice(0, KEEP)) {
      const cells = row.split(',');
      const t = Number(cells[0]);
      if (!Number.isFinite(t)) continue;
      r.data.forEach((d, i) => d.push(cells[i] === '' || cells[i] === undefined || !Number.isFinite(Number(cells[i])) ? null : Number(cells[i])));
    }
    return r;
  }
}

/** Puts two runs on one time line, both starting at 0. */
export function compare(a: Readings, b: Readings): { names: string[]; data: (number | null)[][] } {
  const names = [...a.names.map((n) => `${n} (1)`), ...b.names.map((n) => `${n} (2)`)];
  const rows = new Map<number, (number | null)[]>();
  const put = (r: Readings, from: number) => {
    const t0 = r.data[0]![0] ?? 0;
    r.data[0]!.forEach((t, i) => {
      const key = Math.round((t! - t0!) * 1000) / 1000;
      const row = rows.get(key) ?? names.map(() => null);
      r.names.forEach((_, n) => (row[from + n] = r.data[n + 1]![i] ?? null));
      rows.set(key, row);
    });
  };
  put(a, 0);
  put(b, a.names.length);
  const times = [...rows.keys()].sort((x, y) => x - y);
  return { names, data: [times, ...names.map((_, i) => times.map((t) => rows.get(t)![i]!))] };
}

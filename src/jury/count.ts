/** One ensemble run: hourly precipitation in mm, null where the model has no value. */
export type Run = ReadonlyArray<number | null>;

export interface Verdict {
  /** Runs whose window total is >= threshold. */
  k: number;
  /** Runs with complete data inside the window. */
  n: number;
}

/**
 * Total rain in hours [start, end) for one run, or null if any hour is missing,
 * the window is empty, or the window runs past the data.
 */
export function windowTotal(run: Run, start: number, end: number): number | null {
  const s = Math.floor(start);
  const e = Math.floor(end);
  if (s < 0 || e > run.length || e <= s) return null;
  let sum = 0;
  for (let i = s; i < e; i++) {
    const v = run[i];
    if (v === null || v === undefined || !Number.isFinite(v)) return null;
    sum += v;
  }
  return sum;
}

/** Window totals for every run that has complete data in the window. */
export function windowTotals(runs: ReadonlyArray<Run>, start: number, end: number): number[] {
  const out: number[] = [];
  for (const run of runs) {
    const t = windowTotal(run, start, end);
    if (t !== null) out.push(t);
  }
  return out;
}

/** Small tolerance so 3 x 3.3333 still counts as 10 mm. */
const EPS = 1e-6;

/** Count how many complete runs reach the threshold. */
export function countFromTotals(totals: ReadonlyArray<number>, thresholdMm: number): Verdict {
  let k = 0;
  for (const t of totals) if (t + EPS >= thresholdMm) k++;
  return { k, n: totals.length };
}

export function countJury(
  runs: ReadonlyArray<Run>,
  start: number,
  end: number,
  thresholdMm: number,
): Verdict {
  return countFromTotals(windowTotals(runs, start, end), thresholdMm);
}

export const JAR_COUNT = 12;

/**
 * Jars to fill for k of n runs. round(12k/n), clamped so that
 * 0 jars only when k = 0 and 12 jars only when k = n.
 */
export function jarsFilled(k: number, n: number, jars: number = JAR_COUNT): number {
  if (n <= 0 || k <= 0) return 0;
  if (k >= n) return jars;
  const r = Math.round((jars * k) / n);
  return Math.min(jars - 1, Math.max(1, r));
}

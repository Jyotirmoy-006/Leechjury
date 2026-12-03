import type { Run } from './count';

/** Slider stops, in mm. */
export const THRESHOLDS_MM: ReadonlyArray<number> = [0.1, 0.5, 1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100];

export const MIN_MM = 0.1;
export const MAX_MM = 200;

/** Round a dragged amount to a value people can read: 0.1 mm steps below 2, 0.5 below 10, 1 above. */
export function snapThreshold(mm: number): number {
  if (!Number.isFinite(mm)) return MIN_MM;
  const v = Math.min(MAX_MM, Math.max(MIN_MM, mm));
  const step = v < 2 ? 0.1 : v < 10 ? 0.5 : 1;
  const snapped = Math.round(v / step) * step;
  return Math.max(MIN_MM, Number(snapped.toFixed(1)));
}

/** Index of the slider stop closest to mm (on a log scale). */
export function nearestStep(mm: number): number {
  let best = 0;
  let bestD = Infinity;
  THRESHOLDS_MM.forEach((t, i) => {
    const d = Math.abs(Math.log(t) - Math.log(Math.max(MIN_MM, mm)));
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** True when no run has 1 mm or more over the whole forecast. */
export function weekIsDry(runs: ReadonlyArray<Run>, limitMm = 1): boolean {
  for (const r of runs) {
    let sum = 0;
    for (const v of r) if (typeof v === 'number') sum += v;
    if (sum >= limitMm) return false;
  }
  return true;
}

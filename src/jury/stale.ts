/**
 * Runs older than this many hours are stale. ECMWF ENS publishes about 8.8 h after
 * initialisation and updates every 6 h, so a healthy run is 9–15 h old.
 * See requirements R4.
 */
export const STALE_LIMIT_HOURS = 24;

/** Hours since the run was initialised, or null if the run time is unknown. */
export function runAgeHours(runInitUnix: number | null, nowUnix: number): number | null {
  if (runInitUnix === null || !Number.isFinite(runInitUnix)) return null;
  return (nowUnix - runInitUnix) / 3600;
}

/** Stale exactly when age exceeds the limit. Unknown run time counts as stale. */
export function isStale(
  runInitUnix: number | null,
  nowUnix: number,
  limitHours: number = STALE_LIMIT_HOURS,
): boolean {
  const age = runAgeHours(runInitUnix, nowUnix);
  if (age === null) return true;
  return age > limitHours;
}

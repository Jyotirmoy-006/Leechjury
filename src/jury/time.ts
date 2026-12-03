// Time helpers. Forecast times are unix seconds marking the END of each hourly interval,
// so hour index i covers [times[i] - 3600, times[i]).

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface LocalParts {
  dow: number;
  day: number;
  month: number;
  hour: number;
  /** Days since epoch in local time, for grouping by date. */
  dayKey: number;
}

export function localParts(unix: number, offsetSec: number): LocalParts {
  const d = new Date((unix + offsetSec) * 1000);
  return {
    dow: d.getUTCDay(),
    day: d.getUTCDate(),
    month: d.getUTCMonth(),
    hour: d.getUTCHours(),
    dayKey: Math.floor((unix + offsetSec) / 86400),
  };
}

export function hourStart(times: ReadonlyArray<number>, i: number): number {
  return times[i] - 3600;
}

export function formatClock(hour: number): string {
  if (hour === 0) return 'midnight';
  if (hour === 12) return 'noon';
  return hour < 12 ? `${hour} am` : `${hour - 12} pm`;
}

export function formatDay(p: LocalParts): string {
  return `${DOW[p.dow]} ${p.day} ${MON[p.month]}`;
}

/** "Sat 5 Dec, 2 pm to 6 pm" for hours [start, end). */
export function formatWindow(times: ReadonlyArray<number>, start: number, end: number, offsetSec: number): string {
  if (end <= start || start < 0 || end > times.length) return 'no window';
  const a = localParts(hourStart(times, start), offsetSec);
  const b = localParts(times[end - 1], offsetSec);
  const sameDay = b.dayKey === a.dayKey || (b.dayKey === a.dayKey + 1 && b.hour === 0);
  if (sameDay) return `${formatDay(a)}, ${formatClock(a.hour)} to ${formatClock(b.hour)}`;
  return `${formatDay(a)} ${formatClock(a.hour)} to ${formatDay(b)} ${formatClock(b.hour)}`;
}

export function formatRunTimeUtc(unix: number): string {
  const d = new Date(unix * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${hh}:${mm} UTC`;
}

/** Index of the first hour that has not yet ended. */
export function firstOpenHour(times: ReadonlyArray<number>, nowUnix: number): number {
  const i = times.findIndex((t) => t > nowUnix);
  return i === -1 ? times.length : i;
}

/**
 * Default window: the next Saturday 2 pm to 6 pm local time that is still in the future,
 * else the next 2 pm to 6 pm, else the next 4 hours.
 */
export function defaultWindow(
  times: ReadonlyArray<number>,
  offsetSec: number,
  nowUnix: number,
  length = 4,
): [number, number] {
  const from = firstOpenHour(times, nowUnix);
  const fits = (i: number) => i + length <= times.length;
  let fallback = -1;
  for (let i = from; fits(i); i++) {
    const p = localParts(hourStart(times, i), offsetSec);
    if (p.hour !== 14) continue;
    if (p.dow === 6) return [i, i + length];
    if (fallback === -1) fallback = i;
  }
  if (fallback !== -1) return [fallback, fallback + length];
  const s = Math.max(0, Math.min(from, times.length - length));
  return [s, Math.min(times.length, s + length)];
}

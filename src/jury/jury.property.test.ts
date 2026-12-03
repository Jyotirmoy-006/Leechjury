import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { countJury, jarsFilled, JAR_COUNT, windowTotal, type Run } from './count';
import { inToMm, mmToIn } from './units';
import { isStale } from './stale';
import { parseRuns } from './openmeteo';
import { MAX_MM, MIN_MM, nearestStep, snapThreshold, THRESHOLDS_MM, weekIsDry } from './threshold';
import { firstOpenHour, wettestWindow } from './time';

const HOURS = 48;
const rain = fc.oneof(
  { weight: 3, arbitrary: fc.constant(0) },
  { weight: 6, arbitrary: fc.double({ min: 0, max: 30, noNaN: true }) },
  { weight: 1, arbitrary: fc.constant(null) },
);
const runArb: fc.Arbitrary<Run> = fc.array(rain, { minLength: HOURS, maxLength: HOURS });
const runsArb = fc.array(runArb, { minLength: 0, maxLength: 20 });
const windowArb = fc
  .tuple(fc.integer({ min: 0, max: HOURS }), fc.integer({ min: 0, max: HOURS }))
  .map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as const);
const threshold = fc.double({ min: 0, max: 200, noNaN: true });

describe('jury count', () => {
  it('does not change when runs are reordered', () => {
    fc.assert(
      fc.property(runsArb, windowArb, threshold, fc.integer(), (runs, [s, e], t, seed) => {
        const shuffled = [...runs];
        let x = seed >>> 0;
        for (let i = shuffled.length - 1; i > 0; i--) {
          x = (Math.imul(x, 1103515245) + 12345) >>> 0;
          const j = x % (i + 1);
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        expect(countJury(shuffled, s, e, t)).toEqual(countJury(runs, s, e, t));
      }),
    );
  });

  it('never increases when the threshold rises', () => {
    fc.assert(
      fc.property(runsArb, windowArb, threshold, threshold, (runs, [s, e], a, b) => {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        expect(countJury(runs, s, e, hi).k).toBeLessThanOrEqual(countJury(runs, s, e, lo).k);
      }),
    );
  });

  it('never decreases when the window widens (over complete runs)', () => {
    // Widening can only drop a run from N if it adds a missing hour, so hold the run set fixed.
    const complete = fc.array(
      fc.array(fc.double({ min: 0, max: 30, noNaN: true }), { minLength: HOURS, maxLength: HOURS }),
      { maxLength: 20 },
    );
    fc.assert(
      fc.property(complete, windowArb, fc.nat(HOURS), fc.nat(HOURS), threshold, (runs, [s, e], dl, dr, t) => {
        const narrow = countJury(runs, s, e, t);
        const wide = countJury(runs, Math.max(0, s - dl), Math.min(HOURS, e + dr), t);
        expect(wide.k).toBeGreaterThanOrEqual(narrow.k);
      }),
    );
  });

  it('never has k greater than n, and n never exceeds the number of runs', () => {
    fc.assert(
      fc.property(runsArb, windowArb, threshold, (runs, [s, e], t) => {
        const v = countJury(runs, s, e, t);
        expect(v.k).toBeLessThanOrEqual(v.n);
        expect(v.n).toBeLessThanOrEqual(runs.length);
      }),
    );
  });

  it('excludes runs with a missing hour in the window', () => {
    fc.assert(
      fc.property(runsArb, windowArb, (runs, [s, e]) => {
        const complete = runs.filter((r) => windowTotal(r, s, e) !== null).length;
        expect(countJury(runs, s, e, 0).n).toBe(complete);
      }),
    );
  });
});

describe('jars', () => {
  const kn = fc.integer({ min: 1, max: 200 }).chain((n) => fc.tuple(fc.integer({ min: 0, max: n }), fc.constant(n)));

  it('fills 0 jars only when k = 0 and all 12 only when k = n', () => {
    fc.assert(
      fc.property(kn, ([k, n]) => {
        const j = jarsFilled(k, n);
        expect(j === 0).toBe(k === 0);
        expect(j === JAR_COUNT).toBe(k === n);
      }),
    );
  });

  it('stays within one jar of 12k/n and is monotone in k', () => {
    fc.assert(
      fc.property(kn, ([k, n]) => {
        expect(Math.abs(jarsFilled(k, n) - (12 * k) / n)).toBeLessThanOrEqual(1);
        if (k < n) expect(jarsFilled(k + 1, n)).toBeGreaterThanOrEqual(jarsFilled(k, n));
      }),
    );
  });

  it('fills no jars when no runs cover the window', () => {
    expect(jarsFilled(0, 0)).toBe(0);
  });
});

describe('threshold helpers', () => {
  it('snaps any amount into range, idempotently', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), (mm) => {
        const s = snapThreshold(mm);
        expect(s).toBeGreaterThanOrEqual(MIN_MM);
        expect(s).toBeLessThanOrEqual(MAX_MM);
        expect(snapThreshold(s)).toBe(s);
      }),
    );
  });

  it('keeps every slider stop as it is, and maps it back to its own index', () => {
    THRESHOLDS_MM.forEach((t, i) => {
      expect(snapThreshold(t)).toBe(t);
      expect(nearestStep(t)).toBe(i);
    });
  });

  it('calls a week dry exactly when no run totals 1 mm', () => {
    fc.assert(
      fc.property(runsArb, (runs) => {
        const anyWet = runs.some((r) => r.reduce<number>((a, v) => a + (v ?? 0), 0) >= 1);
        expect(weekIsDry(runs)).toBe(!anyWet);
      }),
    );
  });
});

describe('wettestWindow', () => {
  const times = Array.from({ length: HOURS }, (_, i) => 1_800_000_000 + (i + 1) * 3600);
  const now = fc.integer({ min: 1_800_000_000 - 7200, max: 1_800_000_000 + HOURS * 3600 });

  it('finds a future window whose count no other future window beats, earliest on ties', () => {
    fc.assert(
      fc.property(runsArb, now, fc.double({ min: 0.1, max: 40, noNaN: true }), fc.integer({ min: 1, max: 6 }), (runs, n, t, len) => {
        const w = wettestWindow(runs, times, n, t, len);
        const open = firstOpenHour(times, n);
        let max = 0;
        let firstAtMax = -1;
        for (let s = open; s + len <= HOURS; s++) {
          const k = countJury(runs, s, s + len, t).k;
          if (k > max) { max = k; firstAtMax = s; }
        }
        if (max === 0) expect(w).toBeNull();
        else expect(w).toEqual([firstAtMax, firstAtMax + len]);
      }),
    );
  });
});

describe('units', () => {
  it('round-trips mm to inches and back', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1e4, noNaN: true }), (mm) => {
        expect(inToMm(mmToIn(mm))).toBeCloseTo(mm, 9);
        expect(mmToIn(inToMm(mm))).toBeCloseTo(mm, 9);
      }),
    );
  });
});

describe('stale flag', () => {
  it('is set exactly when run age exceeds the limit', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1_600_000_000, max: 2_000_000_000 }),
        fc.integer({ min: -3600, max: 7 * 86400 }),
        fc.integer({ min: 1, max: 48 }),
        (init, ageSec, limitH) => {
          expect(isStale(init, init + ageSec, limitH)).toBe(ageSec > limitH * 3600);
        },
      ),
    );
  });

  it('treats an unknown run time as stale', () => {
    expect(isStale(null, 1_800_000_000)).toBe(true);
  });
});

describe('parseRuns', () => {
  it('finds the control and every member, in order, and drops empty runs', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 50 }), fc.integer({ min: 0, max: 5 }), (members, empty) => {
        const hourly: Record<string, unknown> = { time: [1, 2], precipitation_ecmwf_ifs025_ensemble: [0, 0] };
        for (let i = 1; i <= members; i++) {
          hourly[`precipitation_member${String(i).padStart(2, '0')}_ecmwf_ifs025_ensemble`] =
            i <= empty ? [null, null] : [i, i];
        }
        hourly['precipitation_member01_ncep_gefs025'] = [9, 9];
        const runs = parseRuns(hourly, 'ecmwf_ifs025_ensemble');
        const kept = members - Math.min(empty, members);
        expect(runs.length).toBe(1 + kept);
        expect(runs.slice(1).map((r) => r[0])).toEqual(
          Array.from({ length: kept }, (_, i) => i + 1 + Math.min(empty, members)),
        );
      }),
    );
  });

  it('reads single-model responses, whose keys carry no model suffix', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 50 }), (members) => {
        const hourly: Record<string, unknown> = { time: [1], precipitation: [0] };
        for (let i = 1; i <= members; i++) hourly[`precipitation_member${String(i).padStart(2, '0')}`] = [i];
        const runs = parseRuns(hourly, 'ecmwf_ifs025_ensemble');
        expect(runs.map((r) => r[0])).toEqual(Array.from({ length: members + 1 }, (_, i) => i));
      }),
    );
  });
});

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  boltPath,
  DISTANT_AT,
  DISTANT_FLASH,
  FLASH_MS,
  maxFlashesPerSecond,
  MAX_FLASH_OPACITY,
  mayFlash,
  MIN_GAP_MS,
  seededRandom,
  STORM_AT,
  STORM_FLASH,
  stormLevel,
  type StormLevel,
} from './storm';

const rank: Record<StormLevel, number> = { calm: 0, distant: 1, storm: 2 };

describe('stormLevel', () => {
  it('never gets calmer as more jars fill', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 11 }), (j) => {
        expect(rank[stormLevel(j + 1)]).toBeGreaterThanOrEqual(rank[stormLevel(j)]);
      }),
    );
  });

  it('is calm below the first threshold and a storm from the second', () => {
    expect(stormLevel(0)).toBe('calm');
    expect(stormLevel(DISTANT_AT - 1)).toBe('calm');
    expect(stormLevel(DISTANT_AT)).toBe('distant');
    expect(stormLevel(STORM_AT - 1)).toBe('distant');
    expect(stormLevel(STORM_AT)).toBe('storm');
    expect(stormLevel(12)).toBe('storm');
  });
});

describe('flash schedule (WCAG 2.3.1: at most three flashes in any one second)', () => {
  it('the storm pattern flashes at most twice in any second', () => {
    expect(maxFlashesPerSecond(STORM_FLASH, FLASH_MS)).toBeLessThanOrEqual(2);
    expect(maxFlashesPerSecond(STORM_FLASH, FLASH_MS)).toBeGreaterThanOrEqual(1);
  });

  it('the distant pattern never flashes above the lit level', () => {
    expect(maxFlashesPerSecond(DISTANT_FLASH, FLASH_MS)).toBe(0);
  });

  it('no key is brighter than the cap, offsets rise from 0 to 1, and it starts and ends dark', () => {
    for (const pattern of [STORM_FLASH, DISTANT_FLASH]) {
      expect(pattern[0].offset).toBe(0);
      expect(pattern.at(-1)!.offset).toBe(1);
      expect(pattern[0].opacity).toBe(0);
      expect(pattern.at(-1)!.opacity).toBe(0);
      pattern.forEach((k, i) => {
        expect(k.opacity).toBeLessThanOrEqual(MAX_FLASH_OPACITY);
        if (i > 0) expect(k.offset).toBeGreaterThan(pattern[i - 1].offset);
      });
    }
  });

  it('repeated presses can never stack: playbacks are at least the minimum gap apart', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 20_000 }), { minLength: 1, maxLength: 60 }), (presses) => {
        const sorted = [...presses].sort((a, b) => a - b);
        let last: number | null = null;
        const played: number[] = [];
        for (const t of sorted) {
          if (mayFlash(last, t)) {
            played.push(t);
            last = t;
          }
        }
        // Any one-second window holds at most one playback, so at most two flashes in total.
        for (const t of played) expect(played.filter((p) => p >= t && p < t + 1000).length).toBe(1);
        played.slice(1).forEach((t, i) => expect(t - played[i]).toBeGreaterThanOrEqual(MIN_GAP_MS));
      }),
    );
  });
});

describe('boltPath', () => {
  const args = fc.tuple(fc.integer(), fc.integer({ min: 0, max: 800 }), fc.integer({ min: 0, max: 800 }), fc.integer({ min: 60, max: 700 }), fc.integer({ min: 0, max: 80 }));

  it('starts at the top where asked, ends where asked, and only ever goes down', () => {
    fc.assert(
      fc.property(args, ([seed, x0, x1, endY, spread]) => {
        const pts = boltPath(seed, x0, x1, endY, spread);
        expect(pts[0]).toEqual({ x: x0, y: 0 });
        expect(pts.at(-1)!.x).toBeCloseTo(x1, 6);
        expect(pts.at(-1)!.y).toBeCloseTo(endY, 6);
        pts.slice(1).forEach((p, i) => expect(p.y).toBeGreaterThan(pts[i].y));
      }),
    );
  });

  it('stays within the spread of the straight line, and is the same for the same seed', () => {
    fc.assert(
      fc.property(args, ([seed, x0, x1, endY, spread]) => {
        const pts = boltPath(seed, x0, x1, endY, spread);
        pts.forEach((p, i) => {
          const t = i / (pts.length - 1);
          expect(Math.abs(p.x - (x0 + (x1 - x0) * t))).toBeLessThanOrEqual(spread + 1e-6);
        });
        expect(boltPath(seed, x0, x1, endY, spread)).toEqual(pts);
      }),
    );
  });
});

describe('seededRandom', () => {
  it('stays in [0, 1) and repeats for a seed', () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const a = seededRandom(seed);
        const b = seededRandom(seed);
        for (let i = 0; i < 20; i++) {
          const v = a();
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(1);
          expect(v).toBe(b());
        }
      }),
    );
  });
});

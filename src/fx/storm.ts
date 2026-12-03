// Pure logic for the storm effects, kept free of DOM code so it can be property-tested.
//
// The effects are a function of how many jars are full, nothing else. They add atmosphere.
// They are not a forecast and the interface never says "a storm is coming".

export type StormLevel = 'calm' | 'distant' | 'storm';

/** Jars (of 12) at which the sky starts to flicker, and at which a bolt strikes. */
export const DISTANT_AT = 5;
export const STORM_AT = 9;

export function stormLevel(jars: number): StormLevel {
  if (jars >= STORM_AT) return 'storm';
  if (jars >= DISTANT_AT) return 'distant';
  return 'calm';
}

// ---------- flash schedule (photosensitivity) ----------

export interface FlashKey {
  /** 0..1 through the effect. */
  offset: number;
  /** Overlay opacity. */
  opacity: number;
}

/** Peak overlay opacity. Kept low so a flash never exceeds the general flash threshold by much. */
export const MAX_FLASH_OPACITY = 0.26;
export const FLASH_MS = 1100;
/** Opacity above which a key counts as "lit" when counting flashes. */
export const LIT_ABOVE = 0.1;

export const STORM_FLASH: ReadonlyArray<FlashKey> = [
  { offset: 0, opacity: 0 },
  { offset: 0.05, opacity: MAX_FLASH_OPACITY },
  { offset: 0.16, opacity: 0.04 },
  { offset: 0.3, opacity: MAX_FLASH_OPACITY * 0.7 },
  { offset: 1, opacity: 0 },
];

export const DISTANT_FLASH: ReadonlyArray<FlashKey> = [
  { offset: 0, opacity: 0 },
  { offset: 0.12, opacity: 0.09 },
  { offset: 1, opacity: 0 },
];

/**
 * Most flashes inside any one-second window when a pattern plays once.
 * A flash is a rise from at-or-below LIT_ABOVE to above it.
 */
export function maxFlashesPerSecond(pattern: ReadonlyArray<FlashKey>, durationMs: number): number {
  const rises: number[] = [];
  for (let i = 1; i < pattern.length; i++) {
    if (pattern[i - 1].opacity <= LIT_ABOVE && pattern[i].opacity > LIT_ABOVE) rises.push(pattern[i].offset * durationMs);
  }
  let best = 0;
  for (const t of rises) {
    const inWindow = rises.filter((r) => r >= t && r < t + 1000).length;
    best = Math.max(best, inWindow);
  }
  return best;
}

/** Minimum gap between two effect playbacks, so repeated presses can never stack flashes. */
export const MIN_GAP_MS = 2500;

export function mayFlash(lastFlashAt: number | null, nowMs: number): boolean {
  return lastFlashAt === null || nowMs - lastFlashAt >= MIN_GAP_MS;
}

// ---------- lightning bolt ----------

export interface BoltPoint {
  x: number;
  y: number;
}

/** Small seeded random numbers (mulberry32), so a bolt can be reproduced in tests. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A jagged bolt from (startX, 0) down to (endX, endY): midpoint displacement along the vertical,
 * so y always increases and x never wanders more than `spread` from the straight line.
 */
export function boltPath(seed: number, startX: number, endX: number, endY: number, spread = 40, segments = 14): BoltPoint[] {
  const rand = seededRandom(seed);
  const pts: BoltPoint[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const line = startX + (endX - startX) * t;
    // No wobble at either end, so the bolt starts and finishes exactly where asked.
    const edge = Math.sin(Math.PI * t);
    const wobble = (rand() * 2 - 1) * spread * edge;
    // Small jitter in y keeps it irregular but strictly increasing.
    const jitter = i === 0 || i === segments ? 0 : (rand() - 0.5) * (endY / segments) * 0.5;
    pts.push({ x: line + wobble, y: (endY * i) / segments + jitter });
  }
  return pts;
}

export function boltToD(pts: ReadonlyArray<BoltPoint>): string {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

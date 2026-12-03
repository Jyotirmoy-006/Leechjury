import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { climbPose, fallPose, MAX_STRIDE, Track } from './gait';

const L = fc.double({ min: 10, max: 80, noNaN: true });
const dist = fc.double({ min: 0, max: 400, noNaN: true });
const start = fc.double({ min: 0, max: 100, noNaN: true });
const EPS = 1e-6;

describe('climbPose', () => {
  it('starts straight at uStart and ends straight at uEnd', () => {
    fc.assert(
      fc.property(start, dist, L, (u0, d, len) => {
        const a = climbPose(0, u0, u0 + d, len);
        const b = climbPose(1, u0, u0 + d, len);
        expect(a.tail).toBeCloseTo(u0, 6);
        expect(a.head).toBeCloseTo(u0 + len, 6);
        expect(b.tail).toBeCloseTo(u0 + d, 6);
        expect(b.head).toBeCloseTo(u0 + d + len, 6);
      }),
    );
  });

  it('never moves the tail or the head backwards', () => {
    fc.assert(
      fc.property(start, dist, L, fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 2, maxLength: 40 }), (u0, d, len, ps) => {
        const sorted = [...ps].sort((x, y) => x - y);
        let prev = climbPose(sorted[0], u0, u0 + d, len);
        for (const p of sorted.slice(1)) {
          const cur = climbPose(p, u0, u0 + d, len);
          expect(cur.tail).toBeGreaterThanOrEqual(prev.tail - EPS);
          expect(cur.head).toBeGreaterThanOrEqual(prev.head - EPS);
          prev = cur;
        }
      }),
    );
  });

  it('keeps the body within its stretch limits', () => {
    fc.assert(
      fc.property(start, dist, L, fc.double({ min: 0, max: 1, noNaN: true }), (u0, d, len, p) => {
        const { tail, head } = climbPose(p, u0, u0 + d, len);
        const span = head - tail;
        expect(span).toBeGreaterThanOrEqual(len * (1 - MAX_STRIDE / 2) - EPS);
        expect(span).toBeLessThanOrEqual(len * (1 + MAX_STRIDE / 2) + EPS);
      }),
    );
  });
});

describe('fallPose', () => {
  const pose = fc.tuple(fc.double({ min: 0, max: 200, noNaN: true }), fc.double({ min: 5, max: 80, noNaN: true }))
    .map(([tail, span]) => ({ tail, head: tail + span }));

  it('starts at the given pose and ends at rest', () => {
    fc.assert(
      fc.property(pose, L, (from, len) => {
        const a = fallPose(0, from, len);
        const b = fallPose(1, from, len);
        expect(a.tail).toBeCloseTo(from.tail, 6);
        expect(a.head).toBeCloseTo(from.head, 6);
        expect(b.tail).toBeCloseTo(0, 6);
        expect(b.head).toBeCloseTo(len, 6);
      }),
    );
  });

  it('never lifts the tail while falling', () => {
    fc.assert(
      fc.property(pose, L, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (from, len, p, q) => {
        const [lo, hi] = p < q ? [p, q] : [q, p];
        expect(fallPose(hi, from, len).tail).toBeLessThanOrEqual(fallPose(lo, from, len).tail + EPS);
      }),
    );
  });
});

describe('Track', () => {
  const pts = fc.array(
    fc.record({ x: fc.double({ min: -100, max: 100, noNaN: true }), y: fc.double({ min: -200, max: 0, noNaN: true }) }),
    { minLength: 2, maxLength: 8 },
  ).filter((ps) => ps.every((p, i) => i === 0 || Math.hypot(p.x - ps[i - 1].x, p.y - ps[i - 1].y) > 1e-3));

  it('starts at the first point, ends at the last, and has unit tangents', () => {
    fc.assert(
      fc.property(pts, fc.double({ min: -50, max: 500, noNaN: true }), (ps, u) => {
        const t = new Track(ps);
        const a = t.at(0);
        const b = t.at(t.length);
        expect(a.x).toBeCloseTo(ps[0].x, 6);
        expect(b.y).toBeCloseTo(ps.at(-1)!.y, 6);
        const m = t.at(u);
        expect(Math.hypot(m.tx, m.ty)).toBeCloseTo(1, 6);
      }),
    );
  });

  it('never puts two points farther apart than the arc between them', () => {
    fc.assert(
      fc.property(pts, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (ps, f, g) => {
        const t = new Track(ps);
        const a = t.at(f * t.length);
        const b = t.at(g * t.length);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(Math.abs(f - g) * t.length + 1e-6);
      }),
    );
  });
});

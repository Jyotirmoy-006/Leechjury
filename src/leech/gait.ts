// Leech kinematics, free of DOM code so it can be property-tested.
//
// A medicinal leech crawls in cycles: with the tail sucker attached it extends the body
// forward, attaches the head sucker, then shortens and pulls the tail up behind it
// (Stern-Tomlinson et al. 1986, J Comp Physiol A, "A kinematic study of crawling behavior
// in the leech, Hirudo medicinalis"). When the suckers come close the body forms a loop.
//
// Positions are arc lengths u along a Track (the path from the jar floor up into the tube).

export interface Pt {
  x: number;
  y: number;
}

export interface TrackPoint extends Pt {
  /** Unit tangent, pointing towards increasing u. */
  tx: number;
  ty: number;
}

export class Track {
  readonly pts: ReadonlyArray<Pt>;
  readonly cum: ReadonlyArray<number>;
  readonly length: number;

  constructor(pts: ReadonlyArray<Pt>) {
    if (pts.length < 2) throw new Error('Track needs at least two points');
    this.pts = pts;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    this.cum = cum;
    this.length = cum[cum.length - 1];
  }

  /** Point and tangent at arc length u, clamped to the track. */
  at(u: number): TrackPoint {
    const v = Math.min(this.length, Math.max(0, u));
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < v) i++;
    const a = this.pts[i - 1];
    const b = this.pts[i];
    const seg = this.cum[i] - this.cum[i - 1] || 1;
    const f = (v - this.cum[i - 1]) / seg;
    const tx = (b.x - a.x) / seg;
    const ty = (b.y - a.y) / seg;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx, ty };
  }
}

export interface Pose {
  /** Arc length of the tail (posterior sucker). */
  tail: number;
  /** Arc length of the head (anterior sucker). */
  head: number;
}

const ease = (q: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, q)));

/** Largest tail advance per crawl cycle, as a share of body length. */
export const MAX_STRIDE = 0.8;

/**
 * Pose at progress p (0..1) of a crawl that moves the tail from uStart to uEnd.
 * Starts and ends straight (span = L). Each cycle extends the head, then pulls the tail.
 * Guarantees: tail and head never move backwards, span stays within L ± stride/2.
 */
export function climbPose(p: number, uStart: number, uEnd: number, L: number): Pose {
  const T = uEnd - uStart;
  if (!(T > 0)) return { tail: Math.max(uStart, uEnd), head: Math.max(uStart, uEnd) + L };
  const n = Math.max(1, Math.ceil(T / (MAX_STRIDE * L)));
  const a = T / n;
  const extended = L + a / 2;
  const contracted = L - a / 2;
  let x = Math.min(1, Math.max(0, p)) * 2 * n;

  let tail = uStart;
  let head = uStart + L;
  const phase = (dur: number, apply: (q: number) => void): boolean => {
    if (x <= dur) {
      apply(ease(x / dur));
      return true;
    }
    apply(1);
    x -= dur;
    return false;
  };

  // Opening half-extension.
  {
    const h0 = head;
    if (phase(0.5, (q) => (head = h0 + (tail + extended - h0) * q))) return { tail, head };
  }
  for (let k = 1; k <= n; k++) {
    const t0 = tail;
    const tTo = head - contracted;
    if (phase(1, (q) => (tail = t0 + (tTo - t0) * q))) return { tail, head };
    if (k < n) {
      const h0 = head;
      const hTo = tail + extended;
      if (phase(1, (q) => (head = h0 + (hTo - h0) * q))) return { tail, head };
    }
  }
  // Closing relax back to straight.
  {
    const h0 = head;
    const hTo = tail + L;
    phase(0.5, (q) => (head = h0 + (hTo - h0) * q));
  }
  return { tail, head };
}

/**
 * Pose at progress p (0..1) of a fall from `from` back to rest (tail at 0, span L).
 * Gravity easing: slow release, fast drop. The tail never moves up.
 */
export function fallPose(p: number, from: Pose, L: number): Pose {
  const q = Math.min(1, Math.max(0, p));
  const g = q * q;
  const tail = from.tail * (1 - g);
  const span0 = from.head - from.tail;
  const span = span0 + (L - span0) * q;
  return { tail, head: tail + span };
}

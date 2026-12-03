// Draws one leech as SVG paths along a Track, given a pose and a time.
// Body: tapered, with a broad tail sucker, narrow head, ring creases (annuli)
// and the two orange dorsal stripes of Hirudo medicinalis.

import type { Pose, Pt, Track } from './gait';

const NS = 'http://www.w3.org/2000/svg';
const SAMPLES = 20;

export interface LeechStyle {
  length: number;
  width: number;
}

export interface Wiggle {
  /** Lateral amplitude at the head, in local units. */
  amp: number;
  /** Angular speed, radians per second. */
  speed: number;
  phase: number;
}

export interface LeechView {
  root: SVGGElement;
  draw(track: Track, pose: Pose, timeSec: number, wiggle: Wiggle): void;
  /** Centre of the body in local units, for bubbles. */
  centre(): Pt;
}

/** Width profile along the body, s = 0 at the tail, 1 at the head. */
export function bodyProfile(s: number): number {
  return 1.15 * (0.78 + 0.6 * s - 1.05 * s * s);
}

function smoothClosed(p: ReadonlyArray<Pt>): string {
  const n = p.length;
  const f = (v: number) => v.toFixed(2);
  let d = `M${f(p[0].x)},${f(p[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n];
    const p1 = p[i];
    const p2 = p[(i + 1) % n];
    const p3 = p[(i + 2) % n];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += `C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(p2.x)},${f(p2.y)}`;
  }
  return d + 'Z';
}

export function createLeech(style: LeechStyle): LeechView {
  const root = document.createElementNS(NS, 'g');
  root.setAttribute('class', 'leech');
  const body = document.createElementNS(NS, 'path');
  body.setAttribute('class', 'leech-body leech-hit');
  const stripes = document.createElementNS(NS, 'path');
  stripes.setAttribute('class', 'leech-stripes');
  const rings = document.createElementNS(NS, 'path');
  rings.setAttribute('class', 'leech-rings');
  const sucker = document.createElementNS(NS, 'ellipse');
  sucker.setAttribute('class', 'leech-sucker');
  const sheen = document.createElementNS(NS, 'path');
  sheen.setAttribute('class', 'leech-sheen');
  // Medicinal leeches have up to five pairs of eye spots on the first segments. Draw three.
  const EYE_PAIRS = [{ k: SAMPLES - 2, r: 0.95 }, { k: SAMPLES - 3, r: 0.8 }, { k: SAMPLES - 4, r: 0.65 }];
  const eyes = EYE_PAIRS.flatMap(() => [0, 1]).map((_, i) => {
    const e = document.createElementNS(NS, 'circle');
    e.setAttribute('class', `leech-eye eye-${i}`);
    return e;
  });
  root.append(body, stripes, rings, sheen, sucker, ...eyes);

  const c: Pt[] = Array.from({ length: SAMPLES }, () => ({ x: 0, y: 0 }));
  let mid: Pt = { x: 0, y: 0 };

  return {
    root,
    centre: () => mid,
    draw(track, pose, t, wig) {
      const span = Math.max(1, pose.head - pose.tail);
      // Volume is roughly conserved: a stretched leech is thinner.
      const thin = Math.min(1.3, Math.max(0.72, Math.sqrt(style.length / span)));
      for (let k = 0; k < SAMPLES; k++) {
        const s = k / (SAMPLES - 1);
        const p = track.at(pose.tail + s * span);
        // Travelling wave, growing towards the free head.
        const off = wig.amp * Math.pow(s, 1.5) * Math.sin(2 * Math.PI * 1.1 * s - wig.speed * t + wig.phase);
        c[k].x = p.x - p.ty * off;
        c[k].y = p.y + p.tx * off;
      }
      mid = c[Math.floor(SAMPLES / 2)];

      const left: Pt[] = [];
      const right: Pt[] = [];
      const normals: Pt[] = [];
      const widths: number[] = [];
      for (let k = 0; k < SAMPLES; k++) {
        const a = c[Math.max(0, k - 1)];
        const b = c[Math.min(SAMPLES - 1, k + 1)];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = -(b.y - a.y) / len;
        const ny = (b.x - a.x) / len;
        const w = (style.width * thin * bodyProfile(k / (SAMPLES - 1))) / 2;
        normals.push({ x: nx, y: ny });
        widths.push(w);
        left.push({ x: c[k].x + nx * w, y: c[k].y + ny * w });
        right.push({ x: c[k].x - nx * w, y: c[k].y - ny * w });
      }
      const tailDir = { x: c[0].x - c[1].x, y: c[0].y - c[1].y };
      const tl = Math.hypot(tailDir.x, tailDir.y) || 1;
      const headDir = { x: c[SAMPLES - 1].x - c[SAMPLES - 2].x, y: c[SAMPLES - 1].y - c[SAMPLES - 2].y };
      const hl = Math.hypot(headDir.x, headDir.y) || 1;
      const tailCap = { x: c[0].x + (tailDir.x / tl) * widths[0] * 0.8, y: c[0].y + (tailDir.y / tl) * widths[0] * 0.8 };
      const headTip = {
        x: c[SAMPLES - 1].x + (headDir.x / hl) * widths[SAMPLES - 1] * 1.4,
        y: c[SAMPLES - 1].y + (headDir.y / hl) * widths[SAMPLES - 1] * 1.4,
      };
      body.setAttribute('d', smoothClosed([tailCap, ...left, headTip, ...right.reverse()]));

      let sd = '';
      let rd = '';
      let hd = '';
      for (const side of [0.32, -0.32]) {
        sd += 'M';
        for (let k = 2; k < SAMPLES - 2; k++) {
          const x = c[k].x + normals[k].x * widths[k] * side * 2;
          const y = c[k].y + normals[k].y * widths[k] * side * 2;
          sd += `${x.toFixed(2)},${y.toFixed(2)} `;
        }
      }
      for (let k = 2; k < SAMPLES - 1; k++) {
        const w = widths[k] * 0.9;
        rd += `M${(c[k].x + normals[k].x * w).toFixed(2)},${(c[k].y + normals[k].y * w).toFixed(2)}L${(c[k].x - normals[k].x * w).toFixed(2)},${(c[k].y - normals[k].y * w).toFixed(2)}`;
      }
      hd = 'M';
      for (let k = 3; k < SAMPLES - 4; k++) {
        const x = c[k].x + normals[k].x * widths[k] * 0.62;
        const y = c[k].y + normals[k].y * widths[k] * 0.62;
        hd += `${x.toFixed(2)},${y.toFixed(2)} `;
      }
      stripes.setAttribute('d', sd);
      rings.setAttribute('d', rd);
      sheen.setAttribute('d', hd);
      sucker.setAttribute('cx', c[0].x.toFixed(2));
      sucker.setAttribute('cy', c[0].y.toFixed(2));
      sucker.setAttribute('rx', (widths[0] * 0.95).toFixed(2));
      sucker.setAttribute('ry', (widths[0] * 0.95).toFixed(2));
      EYE_PAIRS.forEach((pair, n) => {
        for (const side of [1, -1]) {
          const e = eyes[n * 2 + (side === 1 ? 0 : 1)];
          e.setAttribute('cx', (c[pair.k].x + normals[pair.k].x * widths[pair.k] * 0.46 * side).toFixed(2));
          e.setAttribute('cy', (c[pair.k].y + normals[pair.k].y * widths[pair.k] * 0.46 * side).toFixed(2));
          e.setAttribute('r', pair.r.toFixed(2));
        }
      });
    },
  };
}

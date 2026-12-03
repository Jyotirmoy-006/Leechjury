// Hand-drawn SVG of Merryweather's Tempest Prognosticator (1851): twelve pint bottles with
// an inch and a half of rain water, a tube on each neck holding a whalebone trigger, and
// wires to small hammers round a central bell. The jars sit on two tiers of a round plinth
// so no jar hides another. All artwork is original (see .kiro/steering/licence.md).

import { JAR_COUNT } from '../jury/count';
import { climbPose, fallPose, Track, type Pose } from '../leech/gait';
import { createLeech, type LeechView, type Wiggle } from '../leech/render';

const NS = 'http://www.w3.org/2000/svg';
const W = 640;
const H = 600;
const CX = W / 2;
const BELL_Y = 92;
const PIVOT_Y = 168; // hammer ring under the bell

const LEECH_LEN = 44;
const LEECH_W = 10;
const CLIMB_MS = 2000;
const FALL_MS = 750;
const TUG_MS = 450;

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

// Jar geometry in local units: origin at the base centre, up is negative y.
const BODY =
  'M-24,0 C-29,0 -30,-3 -30,-8 L-30,-78 C-30,-94 -13,-100 -10,-108 L-10,-118 L10,-118 L10,-108 ' +
  'C13,-100 30,-94 30,-78 L30,-8 C30,-3 29,0 24,0 Z';
const WATER_Y = -34;
const TUBE_TOP = -152;

/** The path a leech follows: along the floor, up the glass wall, through the neck into the tube. */
const TRACK = new Track([
  { x: -22, y: -6 },
  { x: 6, y: -6 },
  { x: 20, y: -10 },
  { x: 23, y: -22 },
  { x: 23, y: -76 },
  { x: 16, y: -92 },
  { x: 6, y: -104 },
  { x: 0, y: -116 },
  { x: 0, y: TUBE_TOP - 6 },
]);
/** Resting: tail on the floor, body curving up the glass wall. */
const U_REST = 12;
const U_TOP = TRACK.length - LEECH_LEN - 8;

type Motion =
  | { kind: 'rest' }
  | { kind: 'top' }
  | { kind: 'climb'; t0: number; from: number }
  | { kind: 'fall'; t0: number; from: Pose }
  | { kind: 'tug'; t0: number };

interface Jar {
  index: number;
  group: SVGGElement;
  leech: LeechView;
  water: SVGPathElement;
  bone: SVGGElement;
  wire: SVGPathElement;
  wireFrom: { x: number; y: number };
  wireTo: { x: number; y: number };
  hammer: SVGGElement;
  bubbles: SVGGElement;
  scale: number;
  x: number;
  y: number;
  climbed: boolean;
  motion: Motion;
  pose: Pose;
  wiggle: Wiggle;
  seed: number;
  onTop: (() => void) | null;
}

export interface Apparatus {
  svg: SVGSVGElement;
  /** Move jar i's leech. `animate` plays the crawl or fall; `onTop` fires when it trips the trigger. */
  setJar(i: number, climbed: boolean, animate?: boolean, onTop?: () => void): void;
  /** Swing jar i's hammer and ring the bell visually. */
  strike(i: number): void;
  /** Drop pending onTop callbacks (a newer verdict replaced the sequence). */
  cancelPending(): void;
  /** Order in which jars fill: front row centre outwards, then the back row. */
  readonly fillOrder: ReadonlyArray<number>;
  /** Milliseconds from setJar(..., true, true) to onTop. */
  readonly climbMs: number;
  readonly fallMs: number;
  readonly tugMs: number;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function createApparatus(): Apparatus {
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', class: 'apparatus', 'aria-label': 'Twelve glass jars, each holding a leech, around a bell' });
  const defs = el('defs', {}, svg);
  pattern(defs, 'hatch', 4, 35, 0.7, 0.5);
  pattern(defs, 'hatch-fine', 3, -40, 0.45, 0.4);
  pattern(defs, 'hatch-dense', 2.4, 35, 0.6, 0.55);
  const cross = el('pattern', { id: 'cross', width: 5, height: 5, patternUnits: 'userSpaceOnUse' }, defs);
  el('path', { d: 'M0,0 L5,5 M5,0 L0,5', stroke: 'var(--ink)', 'stroke-width': 0.5, opacity: 0.45 }, cross);
  const glow = el('radialGradient', { id: 'bell-glow' }, defs);
  el('stop', { offset: 0, 'stop-color': 'var(--glow)', 'stop-opacity': 0.9 }, glow);
  el('stop', { offset: 1, 'stop-color': 'var(--glow)', 'stop-opacity': 0 }, glow);

  // ----- plinth: lower ring and raised drum -----
  const plinth = el('g', { class: 'plinth' }, svg);
  el('ellipse', { cx: CX, cy: 520, rx: 300, ry: 58, fill: 'url(#cross)', stroke: 'var(--ink)', 'stroke-width': 1.5 }, plinth);
  el('ellipse', { cx: CX, cy: 508, rx: 300, ry: 58, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.5 }, plinth);
  el('ellipse', { cx: CX, cy: 508, rx: 284, ry: 50, fill: 'url(#hatch-fine)', stroke: 'var(--ink)', 'stroke-width': 0.7 }, plinth);
  // Drum wall between the tiers, with an engraved inscription.
  el('path', { d: `M${CX - 262},318 L${CX - 262},430 A262,44 0 0 0 ${CX + 262},430 L${CX + 262},318 Z`, fill: 'url(#hatch-dense)', stroke: 'var(--ink)', 'stroke-width': 1.3 }, plinth);
  el('ellipse', { cx: CX, cy: 318, rx: 262, ry: 44, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.4 }, plinth);
  el('ellipse', { cx: CX, cy: 318, rx: 248, ry: 37, fill: 'url(#hatch-fine)', stroke: 'var(--ink)', 'stroke-width': 0.6 }, plinth);

  const wires = el('g', { class: 'wires' }, svg);
  const backRow = el('g', {}, svg);

  // ----- column, bell, hammers -----
  const column = el('g', { class: 'column' }, svg);
  el('path', { d: `M${CX - 11},322 L${CX - 7},${PIVOT_Y + 6} L${CX + 7},${PIVOT_Y + 6} L${CX + 11},322 Z`, fill: 'url(#hatch)', stroke: 'var(--ink)', 'stroke-width': 1.2 }, column);
  el('ellipse', { cx: CX, cy: PIVOT_Y + 6, rx: 78, ry: 13, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.2 }, column);
  const glowDisc = el('circle', { cx: CX, cy: BELL_Y, r: 120, fill: 'url(#bell-glow)', class: 'bell-glow' }, column);
  const bell = el('g', { class: 'bell' }, column);
  bell.style.transformOrigin = `${CX}px ${BELL_Y - 50}px`;
  el('path', {
    d: `M${CX - 7},${BELL_Y - 50} L${CX + 7},${BELL_Y - 50} L${CX + 7},${BELL_Y - 41} C${CX + 25},${BELL_Y - 39} ${CX + 30},${BELL_Y - 20} ${CX + 32},${BELL_Y + 7} ` +
      `C${CX + 34},${BELL_Y + 23} ${CX + 43},${BELL_Y + 30} ${CX + 48},${BELL_Y + 34} L${CX - 48},${BELL_Y + 34} C${CX - 43},${BELL_Y + 30} ${CX - 34},${BELL_Y + 23} ${CX - 32},${BELL_Y + 7} ` +
      `C${CX - 30},${BELL_Y - 20} ${CX - 25},${BELL_Y - 39} ${CX - 7},${BELL_Y - 41} Z`,
    fill: 'url(#hatch)', stroke: 'var(--ink)', 'stroke-width': 1.7,
  }, bell);
  el('path', { d: `M${CX - 20},${BELL_Y - 24} C${CX - 18},${BELL_Y} ${CX - 16},${BELL_Y + 16} ${CX - 30},${BELL_Y + 29}`, stroke: 'var(--hilite)', 'stroke-width': 3.5, fill: 'none', opacity: 0.85 }, bell);
  el('path', { d: `M${CX - 48},${BELL_Y + 34} Q${CX},${BELL_Y + 46} ${CX + 48},${BELL_Y + 34}`, stroke: 'var(--ink)', 'stroke-width': 1.7, fill: 'none' }, bell);
  // Canopy and finial.
  el('path', {
    d: `M${CX - 74},${PIVOT_Y + 4} C${CX - 80},${BELL_Y - 40} ${CX - 36},${BELL_Y - 76} ${CX},${BELL_Y - 78} C${CX + 36},${BELL_Y - 76} ${CX + 80},${BELL_Y - 40} ${CX + 74},${PIVOT_Y + 4}`,
    fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1, 'stroke-dasharray': '2 3', opacity: 0.55,
  }, column);
  el('circle', { cx: CX, cy: BELL_Y - 83, r: 5, fill: 'var(--brass)', stroke: 'var(--ink)', 'stroke-width': 1.2 }, column);
  const hammers = el('g', { class: 'hammers' }, column);

  const frontRow = el('g', {}, svg);

  // ----- jars -----
  const jars: Jar[] = [];
  const layout = jarLayout();
  layout.forEach((p, i) => {
    const g = el('g', { class: 'jar', 'data-jar': i, 'data-climbed': 'false', transform: `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${p.scale})` });
    (p.row === 'back' ? backRow : frontRow).appendChild(g);
    const parts = drawJar(g, i);
    const leech = createLeech({ length: LEECH_LEN, width: LEECH_W });
    parts.leechLayer.appendChild(leech.root);

    const wire = el('path', { class: 'wire', fill: 'none' }, wires);

    // Hammer i sits on the ring under the bell, at the jar's angle round the ring.
    const ang = ((p.x - CX) / 300) * (Math.PI / 2) * (p.row === 'back' ? -1 : 1) + (p.row === 'back' ? Math.PI : 0);
    const hx = CX + 70 * Math.sin(ang);
    const hy = PIVOT_Y + 6 + 11 * Math.cos(ang);
    // Wire from the whalebone on the tube cap up to this jar's hammer.
    const from = { x: p.x, y: p.y + (TUBE_TOP - 15) * p.scale };
    const to = { x: hx, y: hy };
    const hammer = el('g', { class: 'hammer' }, hammers);
    hammer.style.transformOrigin = `${hx.toFixed(1)}px ${hy.toFixed(1)}px`;
    const tipX = CX + (hx - CX) * 0.62;
    const tipY = BELL_Y + 36;
    el('line', { x1: hx, y1: hy, x2: tipX, y2: tipY, stroke: 'var(--ink)', 'stroke-width': 1.2 }, hammer);
    el('circle', { cx: tipX, cy: tipY, r: 3, fill: 'var(--ink)' }, hammer);

    const seed = fract(Math.sin(i * 12.9898 + 1) * 43758.5453);
    jars.push({
      index: i, group: g, leech, water: parts.water, bone: parts.bone, wire, wireFrom: from, wireTo: to, hammer, bubbles: parts.bubbles,
      scale: p.scale, x: p.x, y: p.y, climbed: false, motion: { kind: 'rest' }, pose: { tail: U_REST, head: U_REST + LEECH_LEN },
      wiggle: { amp: 2.2, speed: 1.6 + seed, phase: seed * 6.28 }, seed, onTop: null,
    });
  });
  // Hammers drawn back to front so the near ones overlap.
  [...hammers.children].sort((a, b) => Number(a.querySelector('line')!.getAttribute('y1')) - Number(b.querySelector('line')!.getAttribute('y1'))).forEach((n) => hammers.appendChild(n));

  const fillOrder: number[] = layout
    .map((p, i) => ({ i, row: p.row, d: Math.abs(p.x - CX) }))
    .sort((a, b) => (a.row === b.row ? a.d - b.d : a.row === 'front' ? -1 : 1))
    .map((o) => o.i);

  // ----- animation loop -----
  let raf = 0;
  const frame = (nowMs: number) => {
    raf = 0;
    const t = nowMs / 1000;
    for (const j of jars) step(j, nowMs, t);
    schedule();
  };
  const schedule = () => {
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', schedule);

  function step(j: Jar, nowMs: number, t: number) {
    const m = j.motion;
    const reduce = reducedMotion();
    let pose: Pose;
    let amp: number;
    if (m.kind === 'climb') {
      const p = reduce ? 1 : (nowMs - m.t0) / CLIMB_MS;
      pose = climbPose(p, m.from, U_TOP, LEECH_LEN);
      amp = 1.2;
      if (p >= 1) arrive(j);
    } else if (m.kind === 'fall') {
      const p = reduce ? 1 : (nowMs - m.t0) / FALL_MS;
      const rel = fallPose(p, { tail: m.from.tail - U_REST, head: m.from.head - U_REST }, LEECH_LEN);
      pose = { tail: rel.tail + U_REST, head: rel.head + U_REST };
      amp = 3.5 * (1 - Math.min(1, p));
      if (p >= 1) {
        j.motion = { kind: 'rest' };
        splash(j, 4);
      }
    } else if (m.kind === 'tug') {
      const p = reduce ? 1 : (nowMs - m.t0) / TUG_MS;
      const push = Math.sin(Math.PI * Math.min(1, p)) * 7;
      pose = { tail: U_TOP, head: U_TOP + LEECH_LEN + push };
      amp = 2;
      if (p >= 1) arrive(j);
    } else if (m.kind === 'top') {
      // Agitated: the head keeps probing out of the tube.
      const probe = 4 + 4 * Math.sin(t * 2.3 + j.seed * 9);
      pose = { tail: U_TOP, head: U_TOP + LEECH_LEN + probe };
      amp = 2.4;
    } else {
      // Resting: breathes, now and then lifts its head and sways.
      const lift = Math.max(0, Math.sin(t * 0.45 + j.seed * 20)) ** 3;
      pose = { tail: U_REST, head: U_REST + LEECH_LEN + 6 * Math.sin(t * 0.9 + j.seed * 5) * 0.5 + lift * 8 };
      amp = 1.6 + lift * 3.5;
    }
    if (reduce) amp = 0;
    j.pose = pose;
    j.wiggle.amp = amp;
    j.leech.draw(TRACK, pose, t, j.wiggle);
    drawWater(j, t);
    drawWire(j);
  }

  function arrive(j: Jar) {
    j.motion = { kind: 'top' };
    const cb = j.onTop;
    j.onTop = null;
    cb?.();
  }

  function drawWater(j: Jar, t: number) {
    const agitation = j.motion.kind === 'climb' || j.motion.kind === 'fall' ? 1.6 : 0.5;
    let d = `M-30,${WATER_Y}`;
    for (let x = -30; x <= 30; x += 6) {
      const y = WATER_Y + agitation * Math.sin(x * 0.25 + t * 2.4 + j.seed * 10);
      d += ` L${x},${y.toFixed(2)}`;
    }
    d += ' L30,2 L-30,2 Z';
    j.water.setAttribute('d', d);
  }

  function drawWire(j: Jar) {
    // Slack when resting, taut once the leech is in the tube.
    const taut = j.motion.kind === 'top' || j.motion.kind === 'tug' ? 1 : 0;
    const { x: x1, y: y1 } = j.wireFrom;
    const { x: x2, y: y2 } = j.wireTo;
    const sag = 26 * (1 - taut);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 + sag;
    j.wire.setAttribute('d', `M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`);
    j.wire.classList.toggle('taut', taut === 1);
  }

  function splash(j: Jar, n: number) {
    if (reducedMotion()) return;
    const c = j.leech.centre();
    for (let k = 0; k < n; k++) {
      const r = 1.2 + Math.random() * 1.8;
      const b = el('circle', { cx: (c.x + (Math.random() - 0.5) * 14).toFixed(1), cy: Math.max(WATER_Y + 4, c.y).toFixed(1), r: r.toFixed(1), class: 'bubble' }, j.bubbles);
      const rise = Math.max(4, Math.max(WATER_Y + 4, c.y) - WATER_Y - 2);
      b.animate(
        [{ transform: 'translate(0,0)', opacity: 0.9 }, { transform: `translate(${((Math.random() - 0.5) * 6).toFixed(1)}px,-${rise.toFixed(1)}px)`, opacity: 0 }],
        { duration: 700 + Math.random() * 600, delay: k * 90, easing: 'ease-out', fill: 'forwards' },
      ).onfinish = () => b.remove();
    }
  }

  schedule();

  return {
    svg,
    fillOrder,
    climbMs: CLIMB_MS,
    fallMs: FALL_MS,
    tugMs: TUG_MS,
    setJar(i, climbed, animate = false, onTop) {
      const j = jars[i];
      const now = performance.now();
      j.group.dataset.climbed = String(climbed);
      j.group.classList.toggle('climbed', climbed);
      j.onTop = null;
      if (climbed) {
        if (!animate) {
          j.motion = { kind: 'top' };
        } else if (j.climbed && (j.motion.kind === 'top' || j.motion.kind === 'tug')) {
          j.motion = { kind: 'tug', t0: now };
          j.onTop = onTop ?? null;
        } else {
          const from = j.motion.kind === 'climb' ? j.pose.tail : j.motion.kind === 'fall' ? j.pose.tail : U_REST;
          j.motion = { kind: 'climb', t0: now, from };
          j.onTop = onTop ?? null;
          splash(j, 3);
        }
      } else if (j.climbed || j.motion.kind !== 'rest') {
        j.motion = animate ? { kind: 'fall', t0: now, from: j.pose } : { kind: 'rest' };
      }
      j.climbed = climbed;
      schedule();
    },
    strike(i) {
      const j = jars[i];
      if (reducedMotion()) return;
      j.hammer.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-14deg)', offset: 0.3 }, { transform: 'rotate(0deg)' }], { duration: 320, easing: 'ease-out' });
      j.bone.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-38deg)', offset: 0.25 }, { transform: 'rotate(0deg)' }], { duration: 600, easing: 'ease-out' });
      bell.animate(
        [{ transform: 'rotate(0)' }, { transform: 'rotate(2.6deg)', offset: 0.2 }, { transform: 'rotate(-1.8deg)', offset: 0.45 }, { transform: 'rotate(0.8deg)', offset: 0.7 }, { transform: 'rotate(0)' }],
        { duration: 800, easing: 'ease-out' },
      );
      glowDisc.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 900, easing: 'ease-out' });
      j.wire.animate([{ strokeWidth: '2.2px' }, { strokeWidth: '1px' }], { duration: 500 });
    },
    cancelPending() {
      for (const j of jars) j.onTop = null;
    },
  };
}

interface Slot {
  x: number;
  y: number;
  scale: number;
  row: 'front' | 'back';
}

/** Two tiers of six. The back tier stands on the raised drum, high enough to clear the front jars. */
function jarLayout(): Slot[] {
  const slots: Slot[] = [];
  for (let k = 0; k < 6; k++) {
    const u = (k - 2.5) / 2.5;
    slots.push({ x: CX + u * 232, y: 336 - 14 * (1 - u * u), scale: 0.8, row: 'back' });
  }
  for (let k = 0; k < 6; k++) {
    const u = (k - 2.5) / 2.5;
    slots.push({ x: CX + u * 254, y: 514 + 16 * (1 - u * u), scale: 0.96, row: 'front' });
  }
  if (slots.length !== JAR_COUNT) throw new Error('layout must have 12 jars');
  return slots;
}

const fract = (x: number) => x - Math.floor(x);

function pattern(defs: SVGDefsElement, id: string, size: number, rot: number, sw: number, op: number) {
  const p = el('pattern', { id, width: size, height: size, patternUnits: 'userSpaceOnUse', patternTransform: `rotate(${rot})` }, defs);
  el('line', { x1: 0, y1: 0, x2: 0, y2: size, stroke: 'var(--ink)', 'stroke-width': sw, opacity: op }, p);
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function drawJar(g: SVGGElement, i: number) {
  el('ellipse', { cx: 0, cy: 1, rx: 32, ry: 5, fill: 'var(--ink)', opacity: 0.18, class: 'deco' }, g);
  el('path', { d: BODY, fill: 'var(--glass)', class: 'deco' }, g);
  const clipId = `jar-clip-${i}`;
  const clip = el('clipPath', { id: clipId }, g);
  el('path', { d: BODY }, clip);
  const water = el('path', { class: 'water', 'clip-path': `url(#${clipId})` }, g);
  // Glass tube on the neck: the leech is visible inside it.
  el('rect', { x: -7.5, y: TUBE_TOP, width: 15, height: -TUBE_TOP - 116, rx: 2, fill: 'var(--glass)', stroke: 'var(--ink)', 'stroke-width': 1.1, class: 'deco' }, g);
  const leechLayer = el('g', { class: 'leech-layer' }, g);
  const bubbles = el('g', { class: 'bubbles' }, g);
  // Glass outline and highlights over the leech.
  el('path', { d: BODY, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.4, class: 'deco' }, g);
  el('path', { d: 'M-22,-12 L-22,-74 C-22,-84 -16,-90 -12,-94', stroke: 'var(--hilite)', 'stroke-width': 3, opacity: 0.75, fill: 'none', 'stroke-linecap': 'round', class: 'deco' }, g);
  el('path', { d: 'M-3,-148 L-3,-122', stroke: 'var(--hilite)', 'stroke-width': 1.5, opacity: 0.7, 'stroke-linecap': 'round', class: 'deco' }, g);
  // Brass collar and the cap with its whalebone trigger.
  el('rect', { x: -12, y: -122, width: 24, height: 7, rx: 1.5, fill: 'var(--brass)', stroke: 'var(--ink)', 'stroke-width': 1, class: 'deco' }, g);
  el('rect', { x: -8.5, y: TUBE_TOP - 5, width: 17, height: 5, rx: 1, fill: 'var(--brass)', stroke: 'var(--ink)', 'stroke-width': 1, class: 'deco' }, g);
  const bone = el('g', { class: 'bone deco' }, g);
  el('path', { d: `M-6,${TUBE_TOP - 5} L-6,${TUBE_TOP - 15} L8,${TUBE_TOP - 19}`, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, bone);
  const label = el('text', { x: 0, y: -60, 'text-anchor': 'middle', class: 'numeral deco' }, g);
  label.textContent = ROMAN[i];
  return { water, leechLayer, bubbles, bone };
}

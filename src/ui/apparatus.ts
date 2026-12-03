// Hand-drawn SVG of Merryweather's Tempest Prognosticator: 12 glass jars in a ring,
// each with a brass tube at the neck, chained to a hammer under a central bell.
// All artwork is original (see .kiro/steering/licence.md).

import { JAR_COUNT } from '../jury/count';

const NS = 'http://www.w3.org/2000/svg';
const CX = 300;
const CY = 400;
const RX = 232;
const RY = 92;
const BELL_X = CX;
const BELL_Y = 92;

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

interface JarView {
  group: SVGGElement;
  leech: SVGGElement;
  tube: SVGRectElement;
}

export interface Apparatus {
  svg: SVGSVGElement;
  /** Set jar i to climbed (true) or resting (false). */
  setJar(i: number, climbed: boolean): void;
  /** Swing the hammer once. */
  swing(): void;
  /** Order in which jars fill: front of the ring first, sweeping round. */
  readonly fillOrder: ReadonlyArray<number>;
}

const LEECH_PATH =
  'M0,0 C3,-4 3,-10 0,-14 C-3,-18 -3,-24 0,-28 C2,-31 2,-34 0,-36 C-2,-34 -3,-31 -2,-28 ' +
  'C-5,-24 -5,-18 -2,-14 C1,-10 1,-4 -2,0 Z';

export function createApparatus(): Apparatus {
  const svg = el('svg', {
    viewBox: '0 0 600 600',
    role: 'img',
    'aria-label': 'A ring of twelve glass jars, each holding a leech, under a bell',
    class: 'apparatus',
  });

  const defs = el('defs', {}, svg);
  // Engraving hatch patterns.
  const hatch = el('pattern', { id: 'hatch', width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' }, defs);
  el('line', { x1: 0, y1: 0, x2: 0, y2: 4, stroke: 'var(--ink)', 'stroke-width': 0.7, opacity: 0.55 }, hatch);
  const hatchFine = el('pattern', { id: 'hatch-fine', width: 3, height: 3, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-40)' }, defs);
  el('line', { x1: 0, y1: 0, x2: 0, y2: 3, stroke: 'var(--ink)', 'stroke-width': 0.4, opacity: 0.4 }, hatchFine);
  const cross = el('pattern', { id: 'cross', width: 5, height: 5, patternUnits: 'userSpaceOnUse' }, defs);
  el('path', { d: 'M0,0 L5,5 M5,0 L0,5', stroke: 'var(--ink)', 'stroke-width': 0.5, opacity: 0.5 }, cross);

  // Base plinth.
  el('ellipse', { cx: CX, cy: CY + 70, rx: RX + 50, ry: RY + 26, fill: 'url(#cross)', stroke: 'var(--ink)', 'stroke-width': 1.5 }, svg);
  el('ellipse', { cx: CX, cy: CY + 58, rx: RX + 50, ry: RY + 26, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.5 }, svg);
  el('ellipse', { cx: CX, cy: CY + 58, rx: RX + 38, ry: RY + 18, fill: 'url(#hatch-fine)', stroke: 'var(--ink)', 'stroke-width': 0.8 }, svg);

  const chains = el('g', { class: 'chains' }, svg);
  const back = el('g', {}, svg);

  // Central column and dome, drawn between back and front jars.
  const column = el('g', {}, svg);
  el('path', { d: `M${CX - 16},${CY + 40} L${CX - 10},${BELL_Y + 70} L${CX + 10},${BELL_Y + 70} L${CX + 16},${CY + 40} Z`, fill: 'url(#hatch)', stroke: 'var(--ink)', 'stroke-width': 1.2 }, column);
  el('ellipse', { cx: CX, cy: BELL_Y + 70, rx: 46, ry: 9, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.2 }, column);

  // Bell.
  const bell = el('g', { class: 'bell' }, column);
  el('path', {
    d: `M${BELL_X - 6},${BELL_Y - 44} L${BELL_X + 6},${BELL_Y - 44} L${BELL_X + 6},${BELL_Y - 36} ` +
      `C${BELL_X + 22},${BELL_Y - 34} ${BELL_X + 26},${BELL_Y - 18} ${BELL_X + 28},${BELL_Y + 6} ` +
      `C${BELL_X + 30},${BELL_Y + 20} ${BELL_X + 38},${BELL_Y + 26} ${BELL_X + 42},${BELL_Y + 30} ` +
      `L${BELL_X - 42},${BELL_Y + 30} C${BELL_X - 38},${BELL_Y + 26} ${BELL_X - 30},${BELL_Y + 20} ${BELL_X - 28},${BELL_Y + 6} ` +
      `C${BELL_X - 26},${BELL_Y - 18} ${BELL_X - 22},${BELL_Y - 34} ${BELL_X - 6},${BELL_Y - 36} Z`,
    fill: 'url(#hatch)',
    stroke: 'var(--ink)',
    'stroke-width': 1.6,
  }, bell);
  el('path', { d: `M${BELL_X - 18},${BELL_Y - 20} C${BELL_X - 16},${BELL_Y} ${BELL_X - 14},${BELL_Y + 14} ${BELL_X - 26},${BELL_Y + 26}`, stroke: 'var(--paper)', 'stroke-width': 3, fill: 'none', opacity: 0.8 }, bell);
  el('path', { d: `M${BELL_X - 42},${BELL_Y + 30} Q${BELL_X},${BELL_Y + 40} ${BELL_X + 42},${BELL_Y + 30}`, stroke: 'var(--ink)', 'stroke-width': 1.6, fill: 'none' }, bell);
  // Hammer on a pivot arm.
  const hammer = el('g', { class: 'hammer' }, column);
  el('line', { x1: BELL_X, y1: BELL_Y + 68, x2: BELL_X + 38, y2: BELL_Y + 40, stroke: 'var(--ink)', 'stroke-width': 2 }, hammer);
  el('circle', { cx: BELL_X + 40, cy: BELL_Y + 37, r: 5, fill: 'var(--ink)' }, hammer);
  // Crown dome over the bell.
  el('path', {
    d: `M${CX - 60},${BELL_Y + 70} C${CX - 64},${BELL_Y - 30} ${CX - 30},${BELL_Y - 60} ${CX},${BELL_Y - 62} ` +
      `C${CX + 30},${BELL_Y - 60} ${CX + 64},${BELL_Y - 30} ${CX + 60},${BELL_Y + 70}`,
    fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1, 'stroke-dasharray': '2 3', opacity: 0.6,
  }, column);
  el('circle', { cx: CX, cy: BELL_Y - 66, r: 5, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.2 }, column);

  const front = el('g', {}, svg);

  const jars: JarView[] = [];
  const positions: Array<{ i: number; y: number; theta: number }> = [];
  for (let i = 0; i < JAR_COUNT; i++) {
    // Jar 0 sits front-left of centre; angles run anticlockwise seen from above.
    const theta = Math.PI + Math.PI / JAR_COUNT + (i * 2 * Math.PI) / JAR_COUNT;
    const x = CX + RX * Math.sin(theta);
    const y = CY - RY * Math.cos(theta);
    const depth = (y - (CY - RY)) / (2 * RY); // 0 back, 1 front
    const scale = 0.72 + 0.28 * depth;
    positions.push({ i, y, theta });

    const g = el('g', { class: 'jar', transform: `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${scale.toFixed(3)})` });
    jars[i] = drawJar(g, i);

    // Chain from tube top to the hammer pivot.
    const tubeTopY = y - 150 * scale;
    el('path', {
      d: `M${x.toFixed(1)},${tubeTopY.toFixed(1)} Q${((x + CX) / 2).toFixed(1)},${(tubeTopY - 40).toFixed(1)} ${CX},${BELL_Y + 68}`,
      class: 'chain', fill: 'none', stroke: 'var(--ink)', 'stroke-width': 0.8, 'stroke-dasharray': '1.5 1.5', opacity: 0.7,
    }, chains);
  }
  // Paint back-to-front so nearer jars overlap farther ones.
  for (const p of [...positions].sort((a, b) => a.y - b.y)) {
    (Math.cos(p.theta) > 0 ? back : front).appendChild(jars[p.i].group);
  }

  // Front-centre jars fill first, then sweep round alternately left and right.
  const fillOrder = [...positions]
    .sort((a, b) => b.y - a.y || a.theta - b.theta)
    .map((p) => p.i);

  return {
    svg,
    fillOrder,
    setJar(i, climbed) {
      const j = jars[i];
      j.group.classList.toggle('climbed', climbed);
    },
    swing() {
      hammer.classList.remove('swing');
      bell.classList.remove('ring');
      // Force reflow so the animation restarts.
      void hammer.getBoundingClientRect();
      hammer.classList.add('swing');
      bell.classList.add('ring');
    },
  };
}

function drawJar(g: SVGGElement, i: number): JarView {
  // Local coords: origin at the jar's base centre, up is negative y.
  const body =
    'M-26,0 C-30,0 -30,-4 -30,-8 L-30,-86 C-30,-98 -14,-104 -10,-110 L-10,-122 L10,-122 L10,-110 ' +
    'C14,-104 30,-98 30,-86 L30,-8 C30,-4 30,0 26,0 Z';
  el('path', { d: body, fill: 'var(--glass)', stroke: 'none' }, g);
  // Water.
  const clipId = `jarclip-${i}`;
  const clip = el('clipPath', { id: clipId }, g);
  el('path', { d: body }, clip);
  el('rect', { x: -32, y: -70, width: 64, height: 72, fill: 'url(#hatch-fine)', 'clip-path': `url(#${clipId})`, class: 'water' }, g);
  el('path', { d: 'M-30,-70 Q0,-66 30,-70', stroke: 'var(--ink)', 'stroke-width': 0.6, fill: 'none', opacity: 0.6 }, g);

  // Brass tube at the neck.
  const tube = el('rect', { x: -6, y: -150, width: 12, height: 30, fill: 'url(#hatch)', stroke: 'var(--ink)', 'stroke-width': 1.2, class: 'tube' }, g);
  // Leech: rests at the bottom, climbs into the neck.
  const leechWrap = el('g', { class: 'leech-wrap' }, g);
  const leech = el('g', { class: 'leech' }, leechWrap);
  el('path', { d: LEECH_PATH, fill: 'var(--leech)', stroke: 'var(--ink)', 'stroke-width': 0.6 }, leech);
  el('circle', { cx: 0, cy: -34, r: 1, fill: 'var(--paper)' }, leech);

  // Glass outline and highlight on top of the leech.
  el('path', { d: body, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.4 }, g);
  el('path', { d: 'M-22,-12 L-22,-84', stroke: 'var(--paper)', 'stroke-width': 3, opacity: 0.7, 'stroke-linecap': 'round' }, g);
  el('rect', { x: -12, y: -126, width: 24, height: 6, fill: 'var(--brass)', stroke: 'var(--ink)', 'stroke-width': 1 }, g);
  // Jar numeral.
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][i];
  const label = el('text', { x: 0, y: -82, 'text-anchor': 'middle', class: 'numeral' }, g);
  label.textContent = roman;

  return { group: g, leech, tube };
}

// Horror atmosphere for Kiroween: fog, candlelight, cobwebs, a spider, a drifting ghost, and a
// storm (lightning bolt, bats) that plays when the jury's verdict is dramatic.
//
// Rules (see .kiro/steering/horror.md):
// - decoration only: aria-hidden, never takes pointer events, never covers text with anything opaque
// - night theme only, and off when the visitor switches effects off or prefers reduced motion
// - the storm never plays on page load, only after a tap, and never twice within MIN_GAP_MS
// - it depends only on how many jars are full, and never says a storm is coming

import { boltPath, boltToD, DISTANT_FLASH, FLASH_MS, mayFlash, STORM_FLASH, stormLevel, type FlashKey, type StormLevel } from './storm';

const NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

function div(cls: string, parent?: Element): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  parent?.appendChild(d);
  return d;
}

export interface Atmosphere {
  root: HTMLElement;
  /**
   * Play the effect for a verdict of `jars` full jars. Returns what played, or 'none' when the
   * effects are off, reduced motion is on, or the last storm was too recent.
   */
  storm(jars: number): StormLevel | 'none';
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** True when the page is in night mode with effects switched on. */
export function effectsActive(): boolean {
  const d = document.documentElement.dataset;
  return d.theme !== 'day' && d.fx !== 'off';
}

/** Radial and ring strands of a corner cobweb, as one path. The web hangs from (0, 0). */
export function cobwebPath(radius = 150, spokes = 6, rings = 4): string {
  const parts: string[] = [];
  const angle = (i: number) => (i / spokes) * (Math.PI / 2);
  for (let s = 0; s <= spokes; s++) {
    parts.push(`M0,0 L${(Math.cos(angle(s)) * radius).toFixed(1)},${(Math.sin(angle(s)) * radius).toFixed(1)}`);
  }
  for (let r = 1; r <= rings; r++) {
    const rad = (r / rings) * radius;
    for (let s = 0; s < spokes; s++) {
      const a = angle(s);
      const b = angle(s + 1);
      const mid = (a + b) / 2;
      // Each strand sags towards the corner between its two spokes.
      const sag = rad * 0.86;
      parts.push(
        `M${(Math.cos(a) * rad).toFixed(1)},${(Math.sin(a) * rad).toFixed(1)} Q${(Math.cos(mid) * sag).toFixed(1)},${(Math.sin(mid) * sag).toFixed(1)} ${(Math.cos(b) * rad).toFixed(1)},${(Math.sin(b) * rad).toFixed(1)}`,
      );
    }
  }
  return parts.join(' ');
}

function toKeyframes(pattern: ReadonlyArray<FlashKey>): Keyframe[] {
  return pattern.map((k) => ({ offset: k.offset, opacity: k.opacity }));
}

export function createAtmosphere(): Atmosphere {
  const root = div('atmos');
  root.setAttribute('aria-hidden', 'true');
  root.dataset.testid = 'atmosphere';
  root.dataset.storms = '0';
  root.dataset.lastStorm = 'none';

  div('fog fog-a', root);
  div('fog fog-b', root);
  div('vignette', root);

  // Cobwebs in both top corners (the right one is the left one mirrored by CSS).
  for (const side of ['left', 'right']) {
    const svg = svgEl('svg', { viewBox: '0 0 150 150', class: `web web-${side}` }, root);
    svgEl('path', { d: cobwebPath(), fill: 'none', stroke: 'currentColor', 'stroke-width': 0.7, 'stroke-linecap': 'round' }, svg);
  }

  // A spider on a thread.
  const spider = div('spider', root);
  div('thread', spider);
  const sp = svgEl('svg', { viewBox: '0 0 24 22', class: 'spider-body' }, spider);
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = 7 + i * 2.6;
      svgEl('path', { d: `M12,${y} q${dir * 6},${-5 + i} ${dir * (9 - i)},${3 + i * 1.4}`, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.9, 'stroke-linecap': 'round' }, sp);
    }
  }
  svgEl('ellipse', { cx: 12, cy: 14, rx: 5.2, ry: 6, fill: 'currentColor' }, sp);
  svgEl('circle', { cx: 12, cy: 7.5, r: 3, fill: 'currentColor' }, sp);
  svgEl('circle', { cx: 10.8, cy: 7, r: 0.7, fill: '#ff5a36' }, sp);
  svgEl('circle', { cx: 13.2, cy: 7, r: 0.7, fill: '#ff5a36' }, sp);

  // A faint ghost that drifts across the page now and then.
  const ghost = div('ghost', root);
  const gs = svgEl('svg', { viewBox: '0 0 60 80', class: 'ghost-svg' }, ghost);
  svgEl('path', { d: 'M10,78 V32 C10,14 20,4 30,4 C40,4 50,14 50,32 V78 L43,70 L36,78 L30,70 L24,78 L17,70 Z', fill: 'currentColor' }, gs);
  svgEl('ellipse', { cx: 23, cy: 31, rx: 3.4, ry: 5.6, fill: 'var(--paper)' }, gs);
  svgEl('ellipse', { cx: 37, cy: 31, rx: 3.4, ry: 5.6, fill: 'var(--paper)' }, gs);
  svgEl('ellipse', { cx: 30, cy: 47, rx: 3.2, ry: 5, fill: 'var(--paper)' }, gs);

  // Lightning.
  const bolt = svgEl('svg', { viewBox: '0 0 1000 700', preserveAspectRatio: 'none', class: 'bolt' }, root);
  const boltGlow = svgEl('path', { class: 'bolt-glow', fill: 'none' }, bolt);
  const boltCore = svgEl('path', { class: 'bolt-core', fill: 'none' }, bolt);
  const flash = div('flash', root);
  const bats = div('bats', root);

  let lastAt: number | null = null;
  let storms = 0;

  function spawnBat(i: number) {
    const bat = div('bat', bats);
    const s = svgEl('svg', { viewBox: '0 0 40 20', class: 'bat-svg' }, bat);
    svgEl('path', { class: 'bat-wing wing-l', d: 'M20,10 C14,2 6,2 0,6 C5,6 7,9 8,13 C11,10 14,11 15,15 C17,12 18,11 20,13 Z', fill: 'currentColor' }, s);
    svgEl('path', { class: 'bat-wing wing-r', d: 'M20,10 C26,2 34,2 40,6 C35,6 33,9 32,13 C29,10 26,11 25,15 C23,12 22,11 20,13 Z', fill: 'currentColor' }, s);
    svgEl('ellipse', { cx: 20, cy: 11, rx: 2.4, ry: 4, fill: 'currentColor' }, s);
    const fromLeft = i / 2 === Math.floor(i / 2); // even bats enter from the left
    const y0 = 8 + i * 9 + Math.random() * 6;
    const w = window.innerWidth;
    const anim = bat.animate(
      [
        { transform: `translate(${fromLeft ? -80 : w + 80}px, ${y0}vh) scale(${0.8 + i * 0.25})`, opacity: 0 },
        { transform: `translate(${fromLeft ? w * 0.3 : w * 0.7}px, ${y0 - 6}vh) scale(${0.8 + i * 0.25})`, opacity: 0.9, offset: 0.3 },
        { transform: `translate(${fromLeft ? w * 0.6 : w * 0.4}px, ${y0 + 4}vh) scale(${0.8 + i * 0.25})`, opacity: 0.9, offset: 0.65 },
        { transform: `translate(${fromLeft ? w + 80 : -80}px, ${y0 - 10}vh) scale(${0.8 + i * 0.25})`, opacity: 0 },
      ],
      { duration: 2600 + i * 350, delay: 140 + i * 160, easing: 'ease-in-out', fill: 'both' },
    );
    anim.onfinish = () => bat.remove();
  }

  return {
    root,
    storm(jars) {
      const level = stormLevel(jars);
      if (level === 'calm' || !effectsActive() || reducedMotion()) return 'none';
      const now = performance.now();
      if (!mayFlash(lastAt, now)) return 'none';
      lastAt = now;
      storms++;
      root.dataset.storms = String(storms);
      root.dataset.lastStorm = level;

      flash.animate(toKeyframes(level === 'storm' ? STORM_FLASH : DISTANT_FLASH), { duration: FLASH_MS, easing: 'linear' });
      if (level === 'storm') {
        const x0 = 180 + Math.random() * 640;
        const pts = boltPath((Math.random() * 1e9) | 0, x0, x0 + (Math.random() - 0.5) * 240, 470 + Math.random() * 60, 46);
        const d = boltToD(pts);
        boltGlow.setAttribute('d', d);
        boltCore.setAttribute('d', d);
        const frames: Keyframe[] = [
          { offset: 0, opacity: 0 },
          { offset: 0.05, opacity: 1 },
          { offset: 0.16, opacity: 0.15 },
          { offset: 0.3, opacity: 0.85 },
          { offset: 1, opacity: 0 },
        ];
        bolt.animate(frames, { duration: FLASH_MS, easing: 'linear' });
        bats.replaceChildren();
        for (let i = 0; i < 3; i++) spawnBat(i);
      }
      return level;
    },
  };
}

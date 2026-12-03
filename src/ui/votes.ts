// "How each run voted": one bar per model run, sorted by its rain total for the window,
// with the threshold drawn as a line. Runs at or above the line vote yes.
// Drag the line (or the chart) to change the rain amount.

import { formatRain, type Unit } from '../jury/units';

const NS = 'http://www.w3.org/2000/svg';
const VW = 600;
const VH = 150;
const PAD_L = 4;
const PAD_R = 4;
const PAD_T = 18;
const PAD_B = 6;

export interface Votes {
  root: HTMLElement;
  render(totals: ReadonlyArray<number>, thresholdMm: number, unit: Unit): void;
}

export function createVotes(onDrag: (mm: number, final: boolean) => void): Votes {
  const root = document.createElement('figure');
  root.className = 'votes';
  root.dataset.testid = 'votes';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'votes-chart');
  const bars = document.createElementNS(NS, 'g');
  const line = document.createElementNS(NS, 'line');
  line.setAttribute('class', 'votes-line');
  const handle = document.createElementNS(NS, 'rect');
  handle.setAttribute('class', 'votes-handle');
  svg.append(bars, line, handle);
  const label = document.createElement('div');
  label.className = 'votes-label';
  const caption = document.createElement('figcaption');
  caption.textContent = 'How each run voted. One bar per run, sorted by its rain in your window. Bars that reach the line vote yes. Drag the line to change the amount.';
  const chartBox = document.createElement('div');
  chartBox.className = 'votes-box';
  chartBox.append(svg, label);
  root.append(chartBox, caption);

  let scaleMax = 1;
  let dragging = false;
  const mmAt = (clientY: number) => {
    const r = svg.getBoundingClientRect();
    const y = ((clientY - r.top) / r.height) * VH;
    const frac = (VH - PAD_B - y) / (VH - PAD_B - PAD_T);
    return Math.max(0, frac * scaleMax);
  };
  svg.addEventListener('pointerdown', (ev) => {
    dragging = true;
    svg.setPointerCapture(ev.pointerId);
    onDrag(mmAt(ev.clientY), false);
  });
  svg.addEventListener('pointermove', (ev) => {
    if (dragging) onDrag(mmAt(ev.clientY), false);
  });
  const stop = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    onDrag(mmAt(ev.clientY), true);
  };
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);

  return {
    root,
    render(totals, thr, unit) {
      const sorted = [...totals].sort((a, b) => a - b);
      const max = sorted.length ? sorted[sorted.length - 1] : 0;
      // Keep the scale steady while dragging so the line follows the finger.
      if (!dragging) scaleMax = Math.max(thr * 1.6, max * 1.08, 1);
      const y = (mm: number) => VH - PAD_B - (Math.min(mm, scaleMax) / scaleMax) * (VH - PAD_B - PAD_T);
      const n = sorted.length;
      const slot = (VW - PAD_L - PAD_R) / Math.max(1, n);
      const bw = Math.max(1, slot * 0.72);
      bars.replaceChildren();
      sorted.forEach((t, k) => {
        const r = document.createElementNS(NS, 'rect');
        const top = Math.min(y(t), VH - PAD_B - 1.5);
        r.setAttribute('x', (PAD_L + k * slot + (slot - bw) / 2).toFixed(2));
        r.setAttribute('y', top.toFixed(2));
        r.setAttribute('width', bw.toFixed(2));
        r.setAttribute('height', (VH - PAD_B - top).toFixed(2));
        r.setAttribute('class', t + 1e-6 >= thr ? 'yes' : 'no');
        bars.appendChild(r);
      });
      const ly = y(thr);
      line.setAttribute('x1', '0');
      line.setAttribute('x2', String(VW));
      line.setAttribute('y1', ly.toFixed(2));
      line.setAttribute('y2', ly.toFixed(2));
      handle.setAttribute('x', '0');
      handle.setAttribute('width', String(VW));
      handle.setAttribute('y', (ly - 10).toFixed(2));
      handle.setAttribute('height', '20');
      label.textContent = `${formatRain(thr, unit)} line`;
      label.style.setProperty('--y', String(ly / VH));
      const yes = sorted.filter((t) => t + 1e-6 >= thr).length;
      svg.setAttribute('aria-label', `${n} runs. ${yes} reach ${formatRain(thr, unit)}. Wettest run: ${formatRain(max, unit)}.`);
      svg.setAttribute('role', 'img');
    },
  };
}

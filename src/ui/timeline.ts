// Week grid: one row per local day (or half-day on phones), one cell per hour. Drag to pick
// a window, or tap one hour and then another. Each cell's bar shows how many runs have rain then.

import { formatDay, hourStart, isTickHour, localParts } from '../jury/time';
import type { Forecast } from '../jury/openmeteo';

export interface TimelineHandlers {
  onInput(start: number, end: number): void;
  onCommit(start: number, end: number): void;
}

export interface Timeline {
  root: HTMLElement;
  render(f: Forecast, start: number, end: number, firstOpen: number, nowUnix: number): void;
  select(start: number, end: number): void;
}

const WET_MM = 0.1;
const TAP_PAIR_MS = 5000;
const KEY_SETTLE_MS = 450;
const NARROW = '(max-width: 520px)';

function div(cls: string, text?: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  return d;
}

export function createTimeline(h: TimelineHandlers): Timeline {
  const root = div('timeline-wrap');
  const head = div('tl-head');
  const grid = div('timeline');
  grid.dataset.testid = 'timeline';
  grid.tabIndex = 0;
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Forecast window. Drag across hours, or tap two hours. Arrow keys move the window; Shift with arrows changes its length.');
  root.append(head, grid);

  let cells: HTMLElement[] = [];
  let sel: [number, number] = [0, 0];
  let minIndex = 0;
  let anchor = -1;
  let moved = false;
  let lastTap = { i: -1, at: 0 };
  let keyTimer = 0;
  let perRow = 24;
  let last: { f: Forecast; firstOpen: number; nowUnix: number } | null = null;

  const narrow = window.matchMedia?.(NARROW);
  narrow?.addEventListener('change', () => {
    if (last) render(last.f, sel[0], sel[1], last.firstOpen, last.nowUnix);
  });

  const paint = () => {
    // cells is sparse: hours on days already over are not drawn.
    cells.forEach((c, i) => {
      c.classList.toggle('sel', i >= sel[0] && i < sel[1]);
      c.classList.toggle('sel-start', i === sel[0]);
      c.classList.toggle('sel-end', i === sel[1] - 1);
    });
  };

  const indexAt = (x: number, y: number): number => {
    const target = document.elementFromPoint(x, y)?.closest<HTMLElement>('.cell');
    if (!target || !grid.contains(target)) return -1;
    return Number(target.dataset.i);
  };

  const rangeFrom = (a: number, b: number): [number, number] => {
    const s = Math.max(minIndex, Math.min(a, b));
    const e = Math.max(a, b) + 1;
    return [s, Math.max(s + 1, e)];
  };

  grid.addEventListener('pointerdown', (ev) => {
    const i = indexAt(ev.clientX, ev.clientY);
    if (i < 0) return;
    ev.preventDefault();
    grid.setPointerCapture(ev.pointerId);
    moved = false;
    const now = performance.now();
    // A second tap within a few seconds extends from the first tap.
    if (lastTap.i >= 0 && now - lastTap.at < TAP_PAIR_MS && lastTap.i !== i) {
      anchor = lastTap.i;
      lastTap = { i: -1, at: 0 };
    } else {
      anchor = Math.max(i, minIndex);
      lastTap = { i: anchor, at: now };
    }
    sel = rangeFrom(anchor, i);
    paint();
    h.onInput(...sel);
  });
  grid.addEventListener('pointermove', (ev) => {
    if (anchor < 0) return;
    const i = indexAt(ev.clientX, ev.clientY);
    if (i < 0) return;
    const next = rangeFrom(anchor, i);
    if (next[0] !== sel[0] || next[1] !== sel[1]) {
      moved = true;
      lastTap = { i: -1, at: 0 };
      sel = next;
      paint();
      h.onInput(...sel);
    }
  });
  const end = () => {
    if (anchor < 0) return;
    anchor = -1;
    if (moved) lastTap = { i: -1, at: 0 };
    h.onCommit(...sel);
  };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', end);

  grid.addEventListener('keydown', (ev) => {
    const n = cells.length;
    let [s, e] = sel;
    if (ev.key === 'ArrowRight' && ev.shiftKey) e = Math.min(n, e + 1);
    else if (ev.key === 'ArrowLeft' && ev.shiftKey) e = Math.max(s + 1, e - 1);
    else if (ev.key === 'ArrowRight') {
      if (e < n) { s++; e++; }
    } else if (ev.key === 'ArrowLeft') {
      if (s > minIndex) { s--; e--; }
    } else if (ev.key === 'ArrowDown') {
      if (e + perRow <= n) { s += perRow; e += perRow; }
    } else if (ev.key === 'ArrowUp') {
      if (s - perRow >= minIndex) { s -= perRow; e -= perRow; }
    } else return;
    ev.preventDefault();
    sel = [s, e];
    paint();
    h.onInput(s, e);
    // Ring once the keys settle, not on every press.
    clearTimeout(keyTimer);
    keyTimer = window.setTimeout(() => h.onCommit(...sel), KEY_SETTLE_MS);
  });

  function render(f: Forecast, start: number, endIdx: number, firstOpen: number, nowUnix: number) {
    last = { f, firstOpen, nowUnix };
    perRow = narrow?.matches ? 12 : 24;
    const labels = perRow === 24 ? ['midnight', '6 am', 'noon', '6 pm'] : ['12', '3', '6', '9'];
    head.replaceChildren(div('day'), ...labels.map((t) => div('tick-label', t)));
    grid.style.setProperty('--per-row', String(perRow));
    grid.replaceChildren();
    cells = [];
    minIndex = Math.min(firstOpen, Math.max(0, f.times.length - 1));
    const off = f.utcOffsetSeconds;
    const today = localParts(nowUnix, off).dayKey;
    let hours: HTMLElement | null = null;
    let rowKey = '';
    f.times.forEach((_, i) => {
      const p = localParts(hourStart(f.times, i), off);
      if (p.dayKey < today) return;
      const half = perRow === 12 ? (p.hour < 12 ? 'am' : 'pm') : '';
      // On phones, drop this morning's row once it is over.
      if (half === 'am' && p.dayKey === today && localParts(nowUnix, off).hour >= 12) return;
      const key = `${p.dayKey}${half}`;
      if (key !== rowKey) {
        rowKey = key;
        const row = div('row');
        const name = p.dayKey === today ? 'Today' : p.dayKey === today + 1 ? (perRow === 12 ? 'Tmrw' : 'Tomorrow') : formatDay(p).replace(/ \w+$/, '');
        const label = div('day', half ? `${name} ${half}` : name);
        label.title = formatDay(p);
        hours = div('hours');
        const rowStart = perRow === 12 && half === 'pm' ? 12 : 0;
        for (let pad = rowStart; pad < p.hour; pad++) hours.appendChild(div('pad'));
        row.append(label, hours);
        grid.appendChild(row);
        const nowP = localParts(nowUnix, off);
        if (p.dayKey === today && (perRow === 24 || (nowP.hour < 12) === (half === 'am'))) {
          const minutes = ((nowUnix + off) / 60) - Math.floor((nowUnix + off) / 3600) * 60;
          const frac = (nowP.hour - rowStart + minutes / 60) / perRow;
          const marker = div('now');
          marker.style.setProperty('--at', String(frac));
          marker.title = 'Now';
          hours.appendChild(marker);
        }
      }
      let wet = 0;
      let have = 0;
      for (const r of f.runs) {
        const v = r[i];
        if (v === null || v === undefined) continue;
        have++;
        if (v >= WET_MM) wet++;
      }
      const cell = div('cell');
      if (i < minIndex) cell.classList.add('past');
      if (isTickHour(p.hour, perRow)) cell.classList.add('tick');
      cell.dataset.i = String(i);
      cell.style.setProperty('--wet', have ? String(wet / have) : '0');
      cell.title = have ? `${formatDay(p)} ${p.hour}:00: ${wet} of ${have} runs show rain this hour` : `${p.hour}:00: no data`;
      cell.appendChild(document.createElement('span'));
      hours!.appendChild(cell);
      cells[i] = cell;
    });
    sel = [start, endIdx];
    lastTap = { i: -1, at: 0 };
    paint();
  }

  return {
    root,
    render,
    select(s, e) {
      sel = [s, e];
      paint();
    },
  };
}

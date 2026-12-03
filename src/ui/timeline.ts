// Week timeline: one row per local day, one cell per hour. Drag to pick a window.
// Each cell's bar height is the share of runs showing at least 0.1 mm that hour.

import { formatDay, hourStart, localParts } from '../jury/time';
import type { Forecast } from '../jury/openmeteo';

export interface TimelineHandlers {
  /** Fires while dragging. */
  onInput(start: number, end: number): void;
  /** Fires on release or keyboard change. */
  onCommit(start: number, end: number): void;
}

export interface Timeline {
  root: HTMLElement;
  render(f: Forecast, start: number, end: number, firstOpen: number): void;
  select(start: number, end: number): void;
}

const WET_MM = 0.1;

export function createTimeline(h: TimelineHandlers): Timeline {
  const root = document.createElement('div');
  root.className = 'timeline';
  root.tabIndex = 0;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Forecast window. Drag across hours, or use arrow keys. Shift and arrows change the length.');

  let cells: HTMLElement[] = [];
  let sel: [number, number] = [0, 0];
  let minIndex = 0;
  let anchor = -1;

  function paint() {
    // cells is sparse: hours on days already over are not drawn.
    cells.forEach((c, i) => c.classList.toggle('sel', i >= sel[0] && i < sel[1]));
  }

  function indexAt(x: number, y: number): number {
    const target = document.elementFromPoint(x, y)?.closest<HTMLElement>('.cell');
    if (!target || !root.contains(target)) return -1;
    return Number(target.dataset.i);
  }

  function rangeFrom(a: number, b: number): [number, number] {
    const s = Math.max(minIndex, Math.min(a, b));
    const e = Math.max(a, b) + 1;
    return [s, Math.max(s + 1, e)];
  }

  root.addEventListener('pointerdown', (ev) => {
    const i = indexAt(ev.clientX, ev.clientY);
    if (i < 0) return;
    ev.preventDefault();
    root.setPointerCapture(ev.pointerId);
    anchor = Math.max(i, minIndex);
    sel = rangeFrom(anchor, anchor);
    paint();
    h.onInput(...sel);
  });
  root.addEventListener('pointermove', (ev) => {
    if (anchor < 0) return;
    const i = indexAt(ev.clientX, ev.clientY);
    if (i < 0) return;
    const next = rangeFrom(anchor, i);
    if (next[0] !== sel[0] || next[1] !== sel[1]) {
      sel = next;
      paint();
      h.onInput(...sel);
    }
  });
  const end = () => {
    if (anchor < 0) return;
    anchor = -1;
    h.onCommit(...sel);
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);

  root.addEventListener('keydown', (ev) => {
    const n = cells.length;
    let [s, e] = sel;
    if (ev.key === 'ArrowRight' && ev.shiftKey) e = Math.min(n, e + 1);
    else if (ev.key === 'ArrowLeft' && ev.shiftKey) e = Math.max(s + 1, e - 1);
    else if (ev.key === 'ArrowRight') {
      if (e < n) { s++; e++; }
    } else if (ev.key === 'ArrowLeft') {
      if (s > minIndex) { s--; e--; }
    } else if (ev.key === 'ArrowDown') {
      if (e + 24 <= n) { s += 24; e += 24; }
    } else if (ev.key === 'ArrowUp') {
      if (s - 24 >= minIndex) { s -= 24; e -= 24; }
    } else return;
    ev.preventDefault();
    sel = [s, e];
    paint();
    h.onCommit(s, e);
  });

  return {
    root,
    render(f, start, endIdx, firstOpen) {
      root.replaceChildren();
      cells = [];
      minIndex = Math.min(firstOpen, Math.max(0, f.times.length - 1));
      let row: HTMLElement | null = null;
      let rowKey = NaN;
      const today = f.times.length ? localParts(hourStart(f.times, minIndex), f.utcOffsetSeconds).dayKey : 0;
      f.times.forEach((_, i) => {
        const p = localParts(hourStart(f.times, i), f.utcOffsetSeconds);
        if (p.dayKey < today) return;
        if (p.dayKey !== rowKey) {
          rowKey = p.dayKey;
          row = document.createElement('div');
          row.className = 'row';
          const label = document.createElement('div');
          label.className = 'day';
          label.textContent = formatDay(p).replace(/ \w+$/, '');
          row.appendChild(label);
          const hours = document.createElement('div');
          hours.className = 'hours';
          // Pad a partial first day so columns line up by clock hour.
          for (let pad = 0; pad < p.hour; pad++) hours.appendChild(document.createElement('div'));
          row.appendChild(hours);
          root.appendChild(row);
        }
        let wet = 0;
        let have = 0;
        for (const r of f.runs) {
          const v = r[i];
          if (v === null || v === undefined) continue;
          have++;
          if (v >= WET_MM) wet++;
        }
        const cell = document.createElement('div');
        cell.className = 'cell';
        if (i < minIndex) cell.classList.add('past');
        if (p.hour === 0 || p.hour === 12) cell.classList.add('tick');
        cell.dataset.i = String(i);
        cell.style.setProperty('--wet', have ? String(wet / have) : '0');
        cell.title = have ? `${p.hour}:00, ${wet} of ${have} runs show rain this hour` : `${p.hour}:00, no data`;
        const bar = document.createElement('span');
        cell.appendChild(bar);
        row!.lastElementChild!.appendChild(cell);
        cells[i] = cell;
      });
      sel = [start, endIdx];
      paint();
    },
    select(s, e) {
      sel = [s, e];
      paint();
    },
  };
}

import { countJury, jarsFilled, JAR_COUNT } from '../jury/count';
import { MODELS, modelById, type ModelInfo } from '../jury/models';
import { fetchForecast, searchPlaces, type Forecast, type Place } from '../jury/openmeteo';
import { isStale, runAgeHours, STALE_LIMIT_HOURS } from '../jury/stale';
import { defaultWindow, firstOpenHour, formatRunTimeUtc, formatWindow } from '../jury/time';
import { formatRain, type Unit } from '../jury/units';
import { createApparatus } from './apparatus';
import { canVibrate, pulse, strikeBell, unlockAudio } from './bell';
import { createTimeline } from './timeline';

const THRESHOLDS_MM = [0.1, 0.5, 1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100];
const DEFAULT_THRESHOLD = THRESHOLDS_MM.indexOf(10);
const STEP_MS = 650;
const CLIMB_MS = 420;

const PRESETS: Place[] = [
  { name: 'Ranchi', detail: 'Jharkhand, India', lat: 23.3432, lon: 85.3094 },
  { name: 'Mumbai', detail: 'Maharashtra, India', lat: 19.0728, lon: 72.8826 },
  { name: 'London', detail: 'England, United Kingdom', lat: 51.5085, lon: -0.1257 },
  { name: 'Bergen', detail: 'Vestland, Norway', lat: 60.3913, lon: 5.3221 },
];

interface State {
  place: Place;
  model: ModelInfo;
  unit: Unit;
  thresholdIdx: number;
  start: number;
  end: number;
  forecast: Forecast | null;
  muted: boolean;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Array<Node | string>): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...kids);
  return node;
}

export function mountApp(root: HTMLElement): void {
  const state: State = {
    place: PRESETS[0],
    model: MODELS[0],
    unit: 'mm',
    thresholdIdx: DEFAULT_THRESHOLD,
    start: 0,
    end: 0,
    forecast: null,
    muted: false,
  };

  // ---------- layout ----------
  const apparatus = createApparatus();
  const placeName = h('span', { className: 'place-name' });
  const gridNote = h('span', { className: 'grid-note' });
  const attribution = h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener', textContent: 'Weather data by Open-Meteo.com' });

  const search = h('input', { type: 'search', placeholder: 'Search a place', ariaLabel: 'Search a place' });
  const results = h('ul', { className: 'results' });
  const presetBar = h('div', { className: 'presets' });
  for (const p of PRESETS) presetBar.append(h('button', { type: 'button', textContent: p.name, onclick: () => choosePlace(p) }));

  const modelBar = h('div', { className: 'seg', role: 'radiogroup', ariaLabel: 'Model' });
  const modelButtons = MODELS.map((m) => {
    const b = h('button', { type: 'button', textContent: `${m.name.split(' ')[0]} (${m.expectedRuns} runs)` });
    b.setAttribute('role', 'radio');
    b.onclick = () => chooseModel(m.id);
    modelBar.append(b);
    return b;
  });

  const banner = h('div', { className: 'banner', hidden: true });
  const count = h('div', { className: 'count', ariaLive: 'polite' });
  const event = h('div', { className: 'event' });
  const provenance = h('div', { className: 'provenance' });
  const shortfall = h('div', { className: 'shortfall', hidden: true });

  const threshold = h('input', { type: 'range', min: '0', max: String(THRESHOLDS_MM.length - 1), step: '1', value: String(DEFAULT_THRESHOLD), id: 'threshold' });
  const thresholdLabel = h('output');
  thresholdLabel.htmlFor.value = 'threshold';
  const unitBtn = h('button', { type: 'button', className: 'small' });
  const muteBtn = h('button', { type: 'button', className: 'small' });
  const ringBtn = h('button', { type: 'button', className: 'ring', textContent: 'Ring the jury' });

  const timeline = createTimeline({
    onInput: (s, e) => { state.start = s; state.end = e; update(false); },
    onCommit: (s, e) => { state.start = s; state.end = e; update(true); },
  });

  root.append(
    h('header', {},
      h('p', { className: 'kicker', textContent: 'Whitby, 1851: twelve leeches, one bell' }),
      h('h1', { textContent: 'The Leech Jury' }),
      h('p', { className: 'sub', textContent: "After George Merryweather's Tempest Prognosticator, refilled with tonight's ensemble weather runs." }),
    ),
    h('section', { className: 'place' },
      h('div', { className: 'where' }, placeName, ' ', gridNote, ' ', attribution),
      h('form', { className: 'search', onsubmit: (ev: Event) => { ev.preventDefault(); void runSearch(); } }, search, h('button', { type: 'submit', textContent: 'Find' })),
      results,
      presetBar,
      modelBar,
    ),
    banner,
    h('section', { className: 'stage' }, apparatus.svg),
    h('section', { className: 'verdict' }, count, event, provenance, shortfall),
    h('section', { className: 'controls' },
      h('label', { className: 'thr' }, h('span', { textContent: 'At least' }), thresholdLabel, threshold),
      h('div', { className: 'btns' }, unitBtn, muteBtn, ringBtn),
    ),
    h('section', { className: 'week' }, h('p', { className: 'hint', textContent: 'Drag across the hours to choose your window. Bar height: how many runs show rain in that hour.' }), timeline.root),
    h('footer', {},
      h('p', { textContent: 'Each jar stands for one twelfth of the model runs. A leech climbs when its share of runs reach your rain amount in your window. This is a count of model runs, not an official warning. It has no track record, and each grid cell is roughly 25 km across, so it cannot resolve a single village.' }),
      h('p', {},
        attribution.cloneNode(true),
        '. Licensed CC BY 4.0. ECMWF IFS ENS data © ECMWF, CC BY 4.0. NOAA GEFS data, public domain. Values shown are summed over your window; no other changes.',
      ),
    ),
  );

  // ---------- behaviour ----------
  let seq: number[] = [];
  let loadCtl: AbortController | null = null;

  document.addEventListener('pointerdown', unlockAudio, { capture: true });
  document.addEventListener('keydown', unlockAudio, { capture: true });

  threshold.addEventListener('input', () => { state.thresholdIdx = Number(threshold.value); update(false); });
  threshold.addEventListener('change', () => { state.thresholdIdx = Number(threshold.value); update(true); });
  unitBtn.onclick = () => { state.unit = state.unit === 'mm' ? 'in' : 'mm'; update(false); };
  muteBtn.onclick = () => { state.muted = !state.muted; update(false); };
  ringBtn.onclick = () => update(true);

  function cancelSequence() {
    seq.forEach((t) => clearTimeout(t));
    seq = [];
  }

  function stale(): boolean {
    return !state.forecast || isStale(state.forecast.runInit, Date.now() / 1000);
  }

  function update(ring: boolean) {
    const f = state.forecast;
    const mm = THRESHOLDS_MM[state.thresholdIdx];
    thresholdLabel.textContent = formatRain(mm, state.unit);
    unitBtn.textContent = state.unit === 'mm' ? 'Show inches' : 'Show mm';
    muteBtn.textContent = state.muted ? 'Bell: off' : 'Bell: on';
    modelButtons.forEach((b, i) => b.setAttribute('aria-checked', String(MODELS[i] === state.model)));
    placeName.textContent = `${state.place.name}${state.place.detail ? ', ' + state.place.detail : ''}`;
    if (!f) return;

    const v = countJury(f.runs, state.start, state.end, mm);
    const jars = jarsFilled(v.k, v.n);
    const isStaleNow = stale();
    const age = runAgeHours(f.runInit, Date.now() / 1000);

    count.textContent = v.n === 0 ? 'No runs cover this window' : `${v.k} of ${v.n} runs`;
    event.textContent = `show at least ${formatRain(mm, state.unit)} of rain, ${formatWindow(f.times, state.start, state.end, f.utcOffsetSeconds)}`;
    provenance.textContent = f.runInit === null
      ? `${f.model.name}. Run time unknown.`
      : `${f.model.name}, run of ${formatRunTimeUtc(f.runInit)} (${age!.toFixed(1)} h ago).`;
    gridNote.textContent = `(model grid point ${Math.abs(f.gridLat).toFixed(2)}° ${f.gridLat >= 0 ? 'N' : 'S'}, ${Math.abs(f.gridLon).toFixed(2)}° ${f.gridLon >= 0 ? 'E' : 'W'})`;

    const shortBy = f.model.expectedRuns - v.n;
    shortfall.hidden = shortBy <= 0 || v.n === 0;
    shortfall.textContent = `Only ${v.n} of the ${f.model.expectedRuns} expected runs have data for this window.`;

    banner.hidden = !isStaleNow;
    banner.textContent = f.runInit === null
      ? 'Stale: the model run time is unknown, so the bell is silent.'
      : `Stale: this model run is ${age!.toFixed(1)} h old (limit ${STALE_LIMIT_HOURS} h). The bell is silent until a newer run arrives.`;

    apparatus.svg.setAttribute('aria-label', `${jars} of ${JAR_COUNT} leeches have climbed: ${count.textContent}`);
    animate(jars, ring && !isStaleNow && !state.muted);
  }

  function animate(jars: number, ring: boolean) {
    cancelSequence();
    const order = apparatus.fillOrder;
    // Leeches outside the verdict slide down at once.
    order.forEach((jar, step) => { if (step >= jars) apparatus.setJar(jar, false); });
    if (!ring) {
      order.forEach((jar, step) => { if (step < jars) apparatus.setJar(jar, true); });
      return;
    }
    for (let step = 0; step < jars; step++) {
      const jar = order[step];
      seq.push(window.setTimeout(() => apparatus.setJar(jar, true), step * STEP_MS));
      seq.push(window.setTimeout(() => {
        apparatus.swing();
        strikeBell();
        pulse(110);
      }, step * STEP_MS + CLIMB_MS));
    }
  }

  async function load() {
    loadCtl?.abort();
    const ctl = new AbortController();
    loadCtl = ctl;
    cancelSequence();
    root.classList.add('loading');
    count.textContent = 'Consulting the jury…';
    event.textContent = '';
    provenance.textContent = '';
    try {
      const f = await fetchForecast(state.place.lat, state.place.lon, state.model, ctl.signal);
      if (ctl.signal.aborted) return;
      const prev = state.forecast;
      state.forecast = f;
      const now = Date.now() / 1000;
      // Keep the chosen window across model switches if it still fits.
      if (!prev || prev.times[0] !== f.times[0] || state.end > f.times.length || state.end <= state.start) {
        [state.start, state.end] = defaultWindow(f.times, f.utcOffsetSeconds, now);
      }
      timeline.render(f, state.start, state.end, firstOpenHour(f.times, now));
      update(true);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      state.forecast = null;
      count.textContent = 'The jury could not be reached';
      event.textContent = (e as Error).message;
      apparatus.fillOrder.forEach((j) => apparatus.setJar(j, false));
    } finally {
      if (loadCtl === ctl) root.classList.remove('loading');
    }
  }

  function choosePlace(p: Place) {
    state.place = p;
    state.forecast = null;
    results.replaceChildren();
    search.value = '';
    void load();
  }

  function chooseModel(id: string) {
    if (state.model.id === id) return;
    state.model = modelById(id);
    void load();
  }

  async function runSearch() {
    const q = search.value.trim();
    if (q.length < 2) return;
    results.replaceChildren(h('li', { textContent: 'Searching…' }));
    try {
      const found = await searchPlaces(q);
      results.replaceChildren(
        ...(found.length
          ? found.map((p) => h('li', {}, h('button', { type: 'button', textContent: `${p.name}, ${p.detail}`, onclick: () => choosePlace(p) })))
          : [h('li', { textContent: 'No place found.' })]),
      );
    } catch (e) {
      results.replaceChildren(h('li', { textContent: (e as Error).message }));
    }
  }

  // Shareable state: ?name=London&lat=51.5&lon=-0.13&model=gfs025&mm=5
  const q = new URLSearchParams(location.search);
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  if (q.has('lat') && q.has('lon') && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    state.place = { name: q.get('name') ?? `${lat.toFixed(2)}, ${lon.toFixed(2)}`, detail: '', lat, lon };
  } else if (q.has('name')) {
    state.place = PRESETS.find((p) => p.name.toLowerCase() === q.get('name')!.toLowerCase()) ?? state.place;
  }
  if (q.has('model')) state.model = modelById(q.get('model')!);
  const mmIdx = THRESHOLDS_MM.indexOf(Number(q.get('mm')));
  if (mmIdx >= 0) { state.thresholdIdx = mmIdx; threshold.value = String(mmIdx); }

  if (!canVibrate()) root.classList.add('no-vibrate');
  update(false);
  void load();
}

import { countFromTotals, jarsFilled, JAR_COUNT, windowTotals } from '../jury/count';
import { MODELS, modelById, type ModelInfo } from '../jury/models';
import { fetchForecast, searchPlaces, type Forecast, type Place } from '../jury/openmeteo';
import { isStale, runAgeHours, STALE_LIMIT_HOURS } from '../jury/stale';
import { THRESHOLDS_MM, nearestStep, snapThreshold, weekIsDry } from '../jury/threshold';
import { defaultWindow, firstOpenHour, formatRunTimeUtc, formatWindow, hourStart, localParts, wettestWindow } from '../jury/time';
import { formatRain, type Unit } from '../jury/units';
import { createAtmosphere } from '../fx/atmosphere';
import { createApparatus } from './apparatus';
import { canVibrate, pulse, rumble, strikeBell, unlockAudio } from './bell';
import { createTimeline } from './timeline';
import { createVotes } from './votes';

/** 1 mm in 4 hours: "will it rain on my harvest at all?" */
const DEFAULT_MM = 1;
const STEP_MS = 420;

const PRESETS: Place[] = [
  { name: 'Whitby', detail: 'North Yorkshire, England', lat: 54.4858, lon: -0.6206 },
  { name: 'Ranchi', detail: 'Jharkhand, India', lat: 23.3432, lon: 85.3094 },
  { name: 'Mumbai', detail: 'Maharashtra, India', lat: 19.0728, lon: 72.8826 },
  { name: 'London', detail: 'England, United Kingdom', lat: 51.5085, lon: -0.1257 },
  { name: 'Bergen', detail: 'Vestland, Norway', lat: 60.3913, lon: 5.3221 },
];
const WET_SUGGESTIONS = ['Bergen', 'London'];

interface State {
  place: Place;
  model: ModelInfo;
  unit: Unit;
  mm: number;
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

function tid<T extends HTMLElement>(node: T, id: string): T {
  node.dataset.testid = id;
  return node;
}

export function mountApp(root: HTMLElement): void {
  const state: State = {
    place: PRESETS[0],
    model: MODELS[0],
    unit: 'mm',
    mm: DEFAULT_MM,
    start: 0,
    end: 0,
    forecast: null,
    muted: false,
  };
  let pendingWindow: { from: number; hours: number } | null = null;
  /** Window kept by local clock when the place changes: days from today, start hour, length. */
  let keepWindow: { day: number; hour: number; hours: number } | null = null;
  /** True while the window is the one the jury picked, not the user. */
  let autoWindow = false;

  // ---------- elements ----------
  const apparatus = createApparatus();
  const atmosphere = createAtmosphere();
  document.body.append(atmosphere.root);
  const themeBtn = tid(h('button', { type: 'button', className: 'small' }), 'theme-toggle');
  const fxBtn = tid(h('button', { type: 'button', className: 'small' }), 'fx-toggle');
  const placeName = tid(h('span', { className: 'place-name' }), 'place-name');
  const gridNote = h('span', { className: 'grid-note' });
  const attribution = h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener', textContent: 'Weather data by Open-Meteo.com' });

  const search = h('input', { type: 'search', placeholder: 'Search any town or village', ariaLabel: 'Search a place', autocomplete: 'off', enterKeyHint: 'search' });
  const results = h('ul', { className: 'results' });
  const presetBar = h('div', { className: 'chips' });
  for (const p of PRESETS) presetBar.append(h('button', { type: 'button', className: 'chip', textContent: p.name, onclick: () => choosePlace(p) }));

  const modelBar = h('div', { className: 'seg', role: 'radiogroup', ariaLabel: 'Weather model' });
  const modelButtons = MODELS.map((m) => {
    const b = h('button', { type: 'button' }, h('b', { textContent: m.name.split(' ')[0] }), ` ${m.expectedRuns} runs`);
    b.setAttribute('role', 'radio');
    b.onclick = () => chooseModel(m.id);
    b.onkeydown = (ev: KeyboardEvent) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return;
      ev.preventDefault();
      const other = MODELS[(MODELS.indexOf(m) + 1) === MODELS.length ? 0 : MODELS.indexOf(m) + 1];
      chooseModel(other.id);
      modelButtons[MODELS.indexOf(other)].focus();
    };
    modelBar.append(b);
    return b;
  });

  const banner = tid(h('div', { className: 'banner', hidden: true, role: 'status' }), 'stale-banner');
  const count = tid(h('div', { className: 'count' }), 'verdict-count');
  const event = tid(h('div', { className: 'event' }), 'verdict-event');
  const jarsLine = h('div', { className: 'jars-line' });
  const provenance = tid(h('div', { className: 'provenance' }), 'provenance');
  const shortfall = tid(h('div', { className: 'shortfall', hidden: true }), 'shortfall');
  const dryHint = tid(h('div', { className: 'dry-hint', hidden: true }), 'dry-hint');
  const windowHint = tid(h('div', { className: 'window-hint', hidden: true }), 'window-hint');
  const errorBox = h('div', { className: 'error-box', hidden: true });
  const live = h('div', { className: 'sr-only', ariaLive: 'polite' });
  // Pinned summary for phones, shown while the main verdict is scrolled away.
  const miniCount = h('b');
  const miniJars = h('span', { className: 'mini-jars', ariaHidden: 'true' });
  const mini = tid(h('button', { type: 'button', className: 'mini-verdict', hidden: true, onclick: () => verdictBox.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, miniJars, miniCount), 'mini-verdict');
  const threshold = h('input', { type: 'range', min: '0', max: String(THRESHOLDS_MM.length - 1), step: '1', id: 'threshold', ariaLabel: 'Rain amount' });
  const thresholdLabel = h('output', { className: 'thr-value' });
  thresholdLabel.htmlFor.value = 'threshold';
  const unitBtn = tid(h('button', { type: 'button', className: 'small' }), 'unit-toggle');
  const muteBtn = tid(h('button', { type: 'button', className: 'small' }), 'mute-toggle');
  const shareBtn = h('button', { type: 'button', className: 'small', textContent: 'Copy link' });
  const ringBtn = tid(h('button', { type: 'button', className: 'ring', textContent: 'Ring the jury', title: 'Replay the verdict with the bell and phone pulses' }), 'ring');
  const tzNote = h('span', { className: 'tz-note' });
  const actions = h('div', { className: 'actions' }, ringBtn, h('div', { className: 'small-btns' }, unitBtn, muteBtn, shareBtn));
  const verdictBox = h('div', { className: 'verdict' }, count, event, actions, windowHint, jarsLine, provenance, shortfall, dryHint, errorBox, live);

  const timeline = createTimeline({
    onInput: (s, e) => { state.start = s; state.end = e; autoWindow = false; update(false); },
    onCommit: (s, e) => { state.start = s; state.end = e; autoWindow = false; update(true, false, true); },
  });
  const votes = createVotes((mm, final) => {
    state.mm = snapThreshold(mm);
    update(final, false, final);
  });

  const how = h('details', { className: 'how' },
    h('summary', { textContent: 'How the jury works' }),
    h('ol', {},
      h('li', { textContent: 'In 1851 George Merryweather of Whitby kept twelve leeches in pint bottles round a bell. A leech that climbed into its tube tripped a whalebone and struck the bell. More strikes meant a storm was more likely. He called them his \u201cjury of philosophical councillors\u201d.' }),
      h('li', { textContent: 'Today\u2019s weather centres run the same forecast many times with slightly different starting conditions. ECMWF runs it 51 times, NOAA 31 times. Each run is one juror.' }),
      h('li', { textContent: 'You choose the hours and the amount of rain that matters to you. The jury counts how many runs reach it. Each jar stands for one twelfth of the runs. The bell strikes once for each jar whose leech climbs, and your phone (Android) pulses with it. The exact count is always written underneath.' }),
      h('li', { textContent: 'A count of runs is not a promise. If 8 of 51 runs show heavy rain, heavy rain is possible but most runs disagree. The runs share the same model errors, and the grid is about 25 km across.' }),
    ),
  );

  root.append(
    h('header', { className: 'masthead' },
      h('div', { className: 'tools' }, fxBtn, themeBtn),
      h('p', { className: 'kicker', textContent: 'Whitby, 1851 \u00b7 twelve leeches, one bell' }),
      h('h1', { textContent: 'The Leech Jury' }),
      h('p', { className: 'sub', textContent: 'Merryweather\u2019s Tempest Prognosticator, refilled with today\u2019s ensemble weather runs.' }),
    ),
    h('div', { className: 'layout' },
      h('section', { className: 'stage-col' },
        h('div', { className: 'where' }, placeName, ' ', gridNote, h('br'), attribution),
        banner,
        h('div', { className: 'stage rising' }, apparatus.svg, h('div', { className: 'rise-caption', ariaHidden: 'true', textContent: 'Lost since 1851. Raised again.' })),
        verdictBox,
      ),
      h('section', { className: 'panel' },
        h('div', { className: 'card' },
          h('h2', { textContent: '1. Where' }),
          h('form', { className: 'search', onsubmit: (ev: Event) => { ev.preventDefault(); void runSearch(); } }, search, h('button', { type: 'submit', textContent: 'Find' })),
          results,
          presetBar,
          h('h3', { textContent: 'Weather model' }),
          modelBar,
        ),
        h('div', { className: 'card' },
          h('h2', {}, '2. When ', tzNote),
          h('p', { className: 'hint', textContent: 'Drag across the hours, or tap a start hour and then an end hour. Shaded bars: how many runs show rain in that hour.' }),
          timeline.root,
        ),
        h('div', { className: 'card' },
          h('h2', { textContent: '3. How much rain matters' }),
          h('label', { className: 'thr' }, h('span', { textContent: 'At least' }), thresholdLabel, threshold),
          votes.root,
        ),
        how,
      ),
    ),
    mini,
    h('aside', { className: 'epitaph' },
      h('div', { className: 'cross', ariaHidden: 'true', textContent: '\u271D' }),
      h('h2', { textContent: 'Here lay the Tempest Prognosticator' }),
      h('p', { className: 'dates', textContent: 'Whitby, 1851' }),
      h('p', { textContent: 'Twelve leeches, one bell, and a jury of philosophical councillors. The original is lost. A non-working replica from 1951 rests in Whitby Museum. This one was raised for Kiroween 2026.' }),
    ),
    h('footer', {},
      h('p', { textContent: 'This counts model runs. It is not an official warning, it has no track record of its own, and each grid cell is roughly 25 km across, so it cannot resolve a single village. For warnings, follow your national weather service.' }),
      h('p', {},
        attribution.cloneNode(true),
        ' (CC BY 4.0). ECMWF IFS ENS data \u00a9 ECMWF, CC BY 4.0. NOAA GEFS data, public domain. Values are summed over your window; no other changes. Art and bell sound are original. ',
        h('a', { href: 'https://github.com/Jyotirmoy-006/Leechjury', target: '_blank', rel: 'noopener', textContent: 'Source on GitHub' }),
        '.',
      ),
    ),
  );

  // ---------- behaviour ----------
  let seq: number[] = [];
  let loadCtl: AbortController | null = null;

  // Browsers only allow sound after a tap or key press.
  const onGesture = () => unlockAudio();
  document.addEventListener('pointerdown', onGesture, { capture: true });
  document.addEventListener('keydown', onGesture, { capture: true });

  threshold.addEventListener('input', () => { state.mm = THRESHOLDS_MM[Number(threshold.value)]; update(false); });
  threshold.addEventListener('change', () => { state.mm = THRESHOLDS_MM[Number(threshold.value)]; update(true, false, true); });
  unitBtn.onclick = () => { state.unit = state.unit === 'mm' ? 'in' : 'mm'; update(false); };
  muteBtn.onclick = () => { state.muted = !state.muted; update(false); };
  ringBtn.onclick = () => update(true, true, true);

  // Theme and effects. data-theme / data-fx are set before first paint by a script in index.html.
  const de = document.documentElement;
  const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
  function paintToggles() {
    const night = de.dataset.theme !== 'day';
    themeBtn.textContent = night ? 'Daylight' : 'Night';
    themeBtn.title = night ? 'Switch to the parchment theme' : 'Back to the candle-lit crypt';
    fxBtn.textContent = de.dataset.fx === 'off' ? 'Effects off' : 'Effects on';
    fxBtn.title = 'Fog, ghost, spider, lightning and bats. Only in the night theme.';
    fxBtn.hidden = !night;
  }
  themeBtn.onclick = () => {
    de.dataset.theme = de.dataset.theme === 'day' ? 'night' : 'day';
    store('leechjury.theme', de.dataset.theme);
    paintToggles();
  };
  fxBtn.onclick = () => {
    de.dataset.fx = de.dataset.fx === 'off' ? 'on' : 'off';
    store('leechjury.fx', de.dataset.fx);
    paintToggles();
  };
  de.dataset.theme ||= 'night';
  de.dataset.fx ||= 'on';
  paintToggles();
  shareBtn.onclick = async () => {
    const url = location.href;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'The Leech Jury', text: `${count.textContent} ${event.textContent}`, url });
      else {
        await navigator.clipboard.writeText(url);
        flash(shareBtn, 'Link copied');
      }
    } catch {
      /* user cancelled the share sheet */
    }
  };

  function flash(btn: HTMLButtonElement, text: string) {
    const old = btn.textContent;
    btn.textContent = text;
    setTimeout(() => (btn.textContent = old), 1600);
  }

  function cancelSequence() {
    seq.forEach((t) => clearTimeout(t));
    seq = [];
    apparatus.cancelPending();
  }

  /** ing plays the sequence. user means a person asked for it, which allows the storm. */
  function update(ring: boolean, replay = false, user = false) {
    if (ring) windowHint.hidden = !autoWindow;
    const f = state.forecast;
    const mm = state.mm;
    threshold.value = String(nearestStep(mm));
    thresholdLabel.textContent = formatRain(mm, state.unit);
    unitBtn.textContent = state.unit === 'mm' ? 'Show inches' : 'Show mm';
    muteBtn.textContent = state.muted ? 'Sound off' : 'Sound on';
    modelButtons.forEach((b, i) => {
      b.setAttribute('aria-checked', String(MODELS[i] === state.model));
      b.tabIndex = MODELS[i] === state.model ? 0 : -1;
    });
    placeName.textContent = `${state.place.name}${state.place.detail ? ', ' + state.place.detail : ''}`;
    if (!f) return;

    const totals = windowTotals(f.runs, state.start, state.end);
    const v = countFromTotals(totals, mm);
    const jars = jarsFilled(v.k, v.n);
    const nowSec = Date.now() / 1000;
    const stale = isStale(f.runInit, nowSec);
    const age = runAgeHours(f.runInit, nowSec);
    const windowText = formatWindow(f.times, state.start, state.end, f.utcOffsetSeconds);

    count.textContent = v.n === 0 ? 'No runs cover this window' : `${v.k} of ${v.n} runs`;
    event.textContent = `show at least ${formatRain(mm, state.unit)} of rain, ${windowText}`;
    windowHint.textContent = 'The jury picked the 4 hours the most runs flag this week. Choose your own hours in step 2.';
    jarsLine.textContent = v.n === 0 ? '' : `${jars} of ${JAR_COUNT} leeches climb. Each jar stands for about ${(v.n / JAR_COUNT).toFixed(1)} runs.`;
    provenance.textContent = f.runInit === null
      ? `${f.model.name}. Run time unknown.`
      : `${f.model.name}, run of ${formatRunTimeUtc(f.runInit)} (${age!.toFixed(1)} h ago).`;
    gridNote.textContent = `· model grid point ${Math.abs(f.gridLat).toFixed(2)}° ${f.gridLat >= 0 ? 'N' : 'S'}, ${Math.abs(f.gridLon).toFixed(2)}° ${f.gridLon >= 0 ? 'E' : 'W'}`;
    tzNote.textContent = `(times in ${f.timezone})`;

    shortfall.hidden = v.n >= f.model.expectedRuns || v.n === 0;
    shortfall.textContent = `Only ${v.n} of the ${f.model.expectedRuns} expected runs have data for this window.`;

    banner.hidden = !stale;
    banner.textContent = f.runInit === null
      ? 'Stale: the model run time is unknown, so the bell stays silent.'
      : `Stale: this model run is ${age!.toFixed(1)} h old (limit ${STALE_LIMIT_HOURS} h). The bell stays silent until a newer run arrives.`;

    const dry = weekIsDry(f.runs);
    dryHint.hidden = !dry;
    if (dry && !dryHint.childElementCount) {
      dryHint.append(
        h('span', { textContent: `A dry week here: no run shows even 1 mm in the next 7 days. To hear the bell, try ` }),
        ...WET_SUGGESTIONS.flatMap((name, i) => [
          i ? ' or ' : '',
          h('button', { type: 'button', className: 'link', textContent: name, onclick: () => choosePlace(PRESETS.find((p) => p.name === name)!) }),
        ]),
        '.',
      );
    }

    votes.render(totals, mm, state.unit);
    miniCount.textContent = v.n === 0 ? 'No runs' : `${v.k} of ${v.n} runs`;
    miniJars.replaceChildren(...Array.from({ length: JAR_COUNT }, (_, i) => h('i', { className: i < jars ? 'on' : '' })));
    apparatus.svg.setAttribute('aria-label', `${jars} of ${JAR_COUNT} leeches have climbed: ${count.textContent} ${event.textContent}`);
    if (ring) live.textContent = `${count.textContent} ${event.textContent}`;
    syncUrl(f);
    animate(jars, ring, ring && !stale && !state.muted, replay, user && ring && !stale);
  }

  function animate(jars: number, play: boolean, sound: boolean, replay = false, storm = false) {
    cancelSequence();
    const order = apparatus.fillOrder;
    // Replay: every leech drops to the floor first, then the jury climbs again.
    order.forEach((jar, step) => { if (replay || step >= jars) apparatus.setJar(jar, false, true); });
    const delay = replay ? apparatus.fallMs + 150 : 0;
    if (!play) {
      order.forEach((jar, step) => { if (step < jars) apparatus.setJar(jar, true, false); });
      return;
    }
    for (let step = 0; step < jars; step++) {
      const jar = order[step];
      seq.push(window.setTimeout(() => {
        apparatus.setJar(jar, true, true, () => {
          apparatus.strike(jar);
          if (sound) {
            strikeBell();
            pulse(110);
          }
          // The last strike of a user-asked sequence sets off the weather effects.
          if (storm && step === jars - 1) {
            const played = atmosphere.storm(jars);
            if (played === 'storm' && sound) window.setTimeout(rumble, 380);
          }
        });
      }, delay + step * STEP_MS));
    }
  }

  function syncUrl(f: Forecast) {
    const q = new URLSearchParams();
    const preset = PRESETS.find((p) => p.lat === state.place.lat && p.lon === state.place.lon);
    q.set('name', state.place.name);
    if (!preset) {
      q.set('lat', state.place.lat.toFixed(4));
      q.set('lon', state.place.lon.toFixed(4));
    }
    if (state.model !== MODELS[0]) q.set('model', state.model.id);
    q.set('mm', String(state.mm));
    if (state.end > state.start && state.start < f.times.length) {
      q.set('from', String(hourStart(f.times, state.start)));
      q.set('h', String(state.end - state.start));
    }
    history.replaceState(null, '', `${location.pathname}?${q}`);
  }

  async function load() {
    loadCtl?.abort();
    const ctl = new AbortController();
    loadCtl = ctl;
    cancelSequence();
    root.classList.add('loading');
    errorBox.hidden = true;
    count.textContent = 'Raising the jury\u2026';
    event.textContent = '';
    jarsLine.textContent = '';
    provenance.textContent = '';
    try {
      const f = await fetchForecast(state.place.lat, state.place.lon, state.model, ctl.signal);
      if (ctl.signal.aborted) return;
      const prev = state.forecast;
      state.forecast = f;
      const now = Date.now() / 1000;
      const open = firstOpenHour(f.times, now);
      if (pendingWindow) {
        const want = pendingWindow.from;
        const i = f.times.findIndex((_, k) => hourStart(f.times, k) === want);
        if (i >= open && i + pendingWindow.hours <= f.times.length) [state.start, state.end] = [i, i + pendingWindow.hours];
        else [state.start, state.end] = defaultWindow(f.times, f.utcOffsetSeconds, now);
        pendingWindow = null;
      } else if (keepWindow && findLocal(f, keepWindow, now, open)) {
        [state.start, state.end] = findLocal(f, keepWindow, now, open)!;
      } else if (!prev || prev.times[0] !== f.times[0] || state.end > f.times.length || state.end <= state.start || state.start < open) {
        const wet = wettestWindow(f.runs, f.times, now, state.mm);
        autoWindow = wet !== null;
        [state.start, state.end] = wet ?? defaultWindow(f.times, f.utcOffsetSeconds, now);
      }
      keepWindow = null;
      dryHint.replaceChildren();
      timeline.render(f, state.start, state.end, open, now);
      update(true);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      state.forecast = null;
      count.textContent = 'The jury could not be reached';
      event.textContent = '';
      errorBox.hidden = false;
      errorBox.replaceChildren(
        h('span', { textContent: `${(e as Error).message}. Check your connection; the forecast service may also be busy. ` }),
        h('button', { type: 'button', className: 'small', textContent: 'Try again', onclick: () => void load() }),
      );
      apparatus.fillOrder.forEach((j) => apparatus.setJar(j, false, true));
    } finally {
      if (loadCtl === ctl) root.classList.remove('loading');
    }
  }

  function choosePlace(p: Place) {
    const f = state.forecast;
    if (f && state.end > state.start && !autoWindow) {
      const now = Date.now() / 1000;
      const a = localParts(hourStart(f.times, state.start), f.utcOffsetSeconds);
      keepWindow = { day: a.dayKey - localParts(now, f.utcOffsetSeconds).dayKey, hour: a.hour, hours: state.end - state.start };
    }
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

  function findLocal(f: Forecast, w: { day: number; hour: number; hours: number }, now: number, open: number): [number, number] | null {
    const today = localParts(now, f.utcOffsetSeconds).dayKey;
    for (let i = open; i + w.hours <= f.times.length; i++) {
      const p = localParts(hourStart(f.times, i), f.utcOffsetSeconds);
      if (p.dayKey - today === w.day && p.hour === w.hour) return [i, i + w.hours];
    }
    return null;
  }

  async function runSearch() {
    const q = search.value.trim();
    if (q.length < 2) return;
    results.replaceChildren(h('li', { className: 'muted', textContent: 'Searching\u2026' }));
    try {
      const found = await searchPlaces(q);
      results.replaceChildren(
        ...(found.length
          ? found.map((p) => h('li', {}, h('button', { type: 'button', textContent: `${p.name}${p.detail ? ', ' + p.detail : ''}`, onclick: () => choosePlace(p) })))
          : [h('li', { className: 'muted', textContent: 'No place found. Try a nearby town.' })]),
      );
    } catch (e) {
      results.replaceChildren(h('li', { className: 'muted', textContent: (e as Error).message }));
    }
  }

  // Shareable state: ?name=London&lat=51.5&lon=-0.13&model=gfs025&mm=5&from=<unix>&h=4
  const q = new URLSearchParams(location.search);
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  if (q.has('lat') && q.has('lon') && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    state.place = { name: (q.get('name') ?? `${lat.toFixed(2)}, ${lon.toFixed(2)}`).slice(0, 80), detail: '', lat, lon };
  } else if (q.has('name')) {
    state.place = PRESETS.find((p) => p.name.toLowerCase() === q.get('name')!.toLowerCase()) ?? state.place;
  }
  if (q.has('model')) state.model = modelById(q.get('model')!);
  const qmm = Number(q.get('mm'));
  if (q.has('mm') && Number.isFinite(qmm) && qmm > 0) state.mm = snapThreshold(qmm);
  const from = Number(q.get('from'));
  const hours = Number(q.get('h'));
  if (Number.isInteger(from) && Number.isInteger(hours) && hours > 0 && hours <= 168) pendingWindow = { from, hours };

  new IntersectionObserver(([e]) => { mini.hidden = e.isIntersecting || !state.forecast; }).observe(verdictBox);

  if (!canVibrate()) root.classList.add('no-vibrate');
  update(false);
  void load();
}

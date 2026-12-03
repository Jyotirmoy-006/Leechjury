import type { Page, Route } from '@playwright/test';

/** Frozen "now" for every test: Thu 3 Dec 2026, 10:00 UTC. */
export const NOW = Date.UTC(2026, 11, 3, 10, 0, 0);
const MIDNIGHT = Date.UTC(2026, 11, 3, 0, 0, 0) / 1000;
const HOURS = 168;

/**
 * Hour index i covers [times[i] - 1 h, times[i]).
 * Sat 5 Dec 14:00–18:00 UTC is indices 63..66. Fri 4 Dec 10:00–12:00 is 35..36.
 */
export const SAT_2PM = 63;
export const FRI_10AM = 35;

export interface FixtureOptions {
  /** Hours between model initialisation and NOW. null makes meta.json fail. */
  runAgeHours?: number | null;
  /** Drop this many members from the end. */
  dropMembers?: number;
  /** Make this run index null at this hour index. */
  nullAt?: { run: number; hour: number };
  /** Ensemble endpoint returns an error. */
  fail?: boolean;
  /** Ensemble endpoint returns an HTML error page, as a proxy might. */
  failHtml?: boolean;
  /** Every run is dry. */
  dry?: boolean;
}

const MODELS = {
  ecmwf_ifs025: { suffix: 'ecmwf_ifs025_ensemble', runs: 51, perHour: (j: number) => j * 0.5 },
  gfs025: { suffix: 'ncep_gefs025', runs: 31, perHour: (j: number) => j * 0.25 },
} as const;

function buildEnsemble(modelId: keyof typeof MODELS, opt: FixtureOptions) {
  const m = MODELS[modelId];
  const time = Array.from({ length: HOURS }, (_, i) => MIDNIGHT + i * 3600);
  const hourly: Record<string, Array<number | null>> = { time };
  const count = m.runs - (opt.dropMembers ?? 0);
  for (let j = 0; j < count; j++) {
    const run = Array.from({ length: HOURS }, () => 0 as number | null);
    if (!opt.dry) {
      for (let i = SAT_2PM; i < SAT_2PM + 4; i++) run[i] = m.perHour(j);
      if (j % 2 === 0) {
        run[FRI_10AM] = 1;
        run[FRI_10AM + 1] = 1;
      }
    }
    if (opt.nullAt && opt.nullAt.run === j) run[opt.nullAt.hour] = null;
    // Single-model responses carry no suffix, like the real API.
    const key = j === 0 ? 'precipitation' : `precipitation_member${String(j).padStart(2, '0')}`;
    hourly[key] = run;
  }
  return {
    latitude: 51.5,
    longitude: -0.25,
    generationtime_ms: 1,
    utc_offset_seconds: 0,
    timezone: 'GMT',
    timezone_abbreviation: 'GMT',
    elevation: 10,
    hourly,
  };
}

export interface Calls {
  ensemble: URL[];
}

export async function mockApi(page: Page, opt: FixtureOptions = {}): Promise<Calls> {
  const calls: Calls = { ensemble: [] };
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(() => {
    (window as unknown as { __vib: number }).__vib = 0;
    // Playwright's own page.evaluate counts as a user gesture, so report activation only after a
    // real (trusted) pointer or key event, the way a person would trigger it.
    let acted = false;
    for (const type of ['pointerdown', 'keydown']) {
      window.addEventListener(type, (e) => { if (e.isTrusted) acted = true; }, { capture: true });
    }
    Object.defineProperty(Navigator.prototype, 'userActivation', {
      configurable: true,
      get: () => ({ hasBeenActive: acted, isActive: acted }),
    });
    Object.defineProperty(Navigator.prototype, 'vibrate', {
      configurable: true,
      value: () => {
        (window as unknown as { __vib: number }).__vib++;
        return true;
      },
    });
  });
  await page.route('https://ensemble-api.open-meteo.com/v1/ensemble?**', (route: Route) => {
    const url = new URL(route.request().url());
    calls.ensemble.push(url);
    if (opt.failHtml) {
      return route.fulfill({ status: 502, contentType: 'text/html', body: '<html><body>Bad gateway</body></html>' });
    }
    if (opt.fail) {
      return route.fulfill({ status: 500, json: { error: true, reason: 'Fixture outage' } });
    }
    const model = (url.searchParams.get('models') ?? 'ecmwf_ifs025') as keyof typeof MODELS;
    return route.fulfill({ json: buildEnsemble(model, opt), headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://ensemble-api.open-meteo.com/data/**', (route: Route) => {
    if (opt.runAgeHours === null) return route.fulfill({ status: 500, body: 'no' });
    const init = NOW / 1000 - (opt.runAgeHours ?? 6) * 3600;
    return route.fulfill({ json: { last_run_initialisation_time: init }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://geocoding-api.open-meteo.com/**', (route: Route) =>
    route.fulfill({
      json: { results: [{ name: 'Testville', latitude: 10, longitude: 20, admin1: 'Test Province', country: 'Testland' }] },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
  return calls;
}

export async function vibrations(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __vib: number }).__vib);
}

export async function resetVibrations(page: Page): Promise<void> {
  await page.evaluate(() => ((window as unknown as { __vib: number }).__vib = 0));
}

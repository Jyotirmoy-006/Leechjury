import type { Run } from './count';
import type { ModelInfo } from './models';

export interface Forecast {
  model: ModelInfo;
  /** Unix seconds (UTC) marking the END of each hourly interval. */
  times: number[];
  runs: Run[];
  utcOffsetSeconds: number;
  timezone: string;
  gridLat: number;
  gridLon: number;
  /** Model initialisation time, unix seconds UTC, or null if unknown. */
  runInit: number | null;
}

interface EnsembleResponse {
  latitude: number;
  longitude: number;
  utc_offset_seconds: number;
  timezone: string;
  hourly?: Record<string, Array<number | null>>;
  error?: boolean;
  reason?: string;
}

/** Pull the control run and all members for one model out of an ensemble response. */
export function parseRuns(hourly: Record<string, unknown>, suffix: string): Run[] {
  // Multi-model responses suffix keys with the model ("precipitation_member01_ncep_gefs025");
  // single-model responses do not ("precipitation_member01"). Prefer the suffixed form.
  const collect = (tail: string) => {
    const memberRe = new RegExp(`^precipitation_member(\\d+)${tail}$`);
    const found: Array<[number, string]> = [];
    for (const key of Object.keys(hourly)) {
      if (key === `precipitation${tail}`) found.push([0, key]);
      else {
        const m = memberRe.exec(key);
        if (m) found.push([Number(m[1]), key]);
      }
    }
    return found;
  };
  let keys = collect(`_${suffix}`);
  if (keys.length === 0) keys = collect('');
  keys.sort((a, b) => a[0] - b[0]);
  const runs: Run[] = [];
  for (const [, key] of keys) {
    const arr = hourly[key];
    if (!Array.isArray(arr)) continue;
    const run = arr.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null));
    // A run with no values at all did not arrive.
    if (run.some((v) => v !== null)) runs.push(run);
  }
  return runs;
}

const BASE = 'https://ensemble-api.open-meteo.com';

/** Parse JSON, turning HTML error pages and bad bodies into a readable error. */
async function readJson<T>(res: Response): Promise<T> {
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('json')) throw new Error(`The forecast service replied with an error page (HTTP ${res.status})`);
  try {
    return (await res.json()) as T;
  } catch {
    throw new Error(`The forecast service sent an unreadable reply (HTTP ${res.status})`);
  }
}

export async function fetchRunInit(model: ModelInfo, signal?: AbortSignal): Promise<number | null> {
  try {
    const res = await fetch(`${BASE}/data/${model.suffix}/static/meta.json`, { signal });
    if (!res.ok) return null;
    const meta = (await res.json()) as { last_run_initialisation_time?: unknown };
    const t = meta.last_run_initialisation_time;
    return typeof t === 'number' && Number.isFinite(t) ? t : null;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    return null;
  }
}

export async function fetchForecast(
  lat: number,
  lon: number,
  model: ModelInfo,
  signal?: AbortSignal,
): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: 'precipitation',
    models: model.id,
    forecast_days: '7',
    timezone: 'auto',
    timeformat: 'unixtime',
  });
  const [res, runInit] = await Promise.all([
    fetch(`${BASE}/v1/ensemble?${params}`, { signal }),
    fetchRunInit(model, signal),
  ]);
  const body = await readJson<EnsembleResponse>(res);
  if (!res.ok || body.error || !body.hourly) {
    throw new Error(body.reason ?? `Forecast request failed (HTTP ${res.status})`);
  }
  const times = (body.hourly.time ?? []).filter((t): t is number => typeof t === 'number');
  return {
    model,
    times,
    runs: parseRuns(body.hourly, model.suffix),
    utcOffsetSeconds: body.utc_offset_seconds,
    timezone: body.timezone,
    gridLat: body.latitude,
    gridLon: body.longitude,
    runInit,
  };
}

export interface Place {
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ name: query, count: '6', language: 'en', format: 'json' });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal });
  if (!res.ok) throw new Error(`Place search failed (HTTP ${res.status})`);
  const body = (await res.json()) as {
    results?: Array<{ name: string; latitude: number; longitude: number; admin1?: string; country?: string }>;
  };
  return (body.results ?? []).map((r) => ({
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

# Design: Leech Jury

Static site (Vite + TypeScript, no framework). No backend, no key. Deploys to any static host.

## Modules

| Path | Role | Tested by |
|---|---|---|
| `src/jury/count.ts` | `windowTotal`, `countJury`, `jarsFilled` | property tests |
| `src/jury/units.ts` | mm ↔ inch | property tests |
| `src/jury/stale.ts` | run age and stale flag (R4) | property tests |
| `src/jury/openmeteo.ts` | fetch + `parseRuns`, run time from `meta.json`, place search | property tests (parsing) |
| `src/jury/time.ts` | local-time formatting, default window | — |
| `src/ui/apparatus.ts` | SVG ring of 12 jars, bell, hammer | manual |
| `src/ui/bell.ts` | Web Audio bell, `navigator.vibrate` pulses | manual, on phone |
| `src/ui/timeline.ts` | 7 × 24 hour grid, drag/keyboard window selection | manual |
| `src/ui/app.ts` | state, verdict text, strike sequence | manual |

`src/jury/` has no DOM code. `src/ui/` may not contain `%` (lint hook).

## Data flow

1. Place + model → `GET /v1/ensemble?hourly=precipitation&models=<id>&timeformat=unixtime&timezone=auto`
   and `GET /data/<suffix>/static/meta.json` in parallel.
2. `parseRuns` reads the control run and members. Keys are suffixed only in multi-model
   responses, so both forms are accepted.
3. Hour index i covers `[time[i] − 1 h, time[i])`. A window is `[start, end)` over indices.
4. On every input: recount, update text, set jars silently. On release: run the strike sequence
   (650 ms per jar; bell + 110 ms pulse when each leech reaches its tube). A new release cancels it.
5. Stale or muted: jars still move, the bell and pulses do not.

## Decisions

- **One model at a time.** ECMWF (51) and GEFS (31) are not pooled; pooling would weight GEFS by
  its member count, which has no meteorological meaning.
- **Clamped jar rounding** (R2.2) so 1 of 51 runs shows one jar, not zero.
- **Stale limit 24 h** (R4) because ECMWF publishes about 8.8 h after initialisation and runs are sometimes late (16 h old observed).
- **Past hours** stay visible but cannot be selected.

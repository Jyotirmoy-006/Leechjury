# Design: Leech Jury

Static site (Vite + TypeScript, no framework, no backend, no key). Hosted on Vercel.

## Modules

| Path | Role | Tested by |
|---|---|---|
| `src/jury/count.ts` | `windowTotal`, `countJury`, `jarsFilled` | property tests |
| `src/jury/threshold.ts` | slider stops, drag snapping, dry-week check | property tests |
| `src/jury/units.ts` | mm ↔ inch | property tests |
| `src/jury/stale.ts` | run age and stale flag (R4) | property tests |
| `src/jury/openmeteo.ts` | fetch + `parseRuns`, run time from `meta.json`, place search | property tests, browser tests |
| `src/jury/time.ts` | local-time formatting, default window | browser tests |
| `src/leech/gait.ts` | crawl and fall kinematics along a track (R8) | property tests |
| `src/leech/render.ts` | leech body as SVG paths from a pose | screenshots |
| `src/ui/apparatus.ts` | two-tier plinth, 12 jars, wires, hammers, bell, animation loop | browser tests (visibility), screenshots |
| `src/ui/bell.ts` | Web Audio bell, `navigator.vibrate` pulses | browser tests (pulse count), phone |
| `src/ui/timeline.ts` | 7 × 24 grid: drag, two taps, keyboard | browser tests (mouse, touch, keys) |
| `src/ui/votes.ts` | one bar per run, draggable threshold line (R9) | browser tests |
| `src/ui/app.ts` | state, verdict text, strike sequence, URL state, empty and error states | browser tests |

`src/jury/` and `src/leech/gait.ts` have no DOM code. `src/ui/` may not contain `%` (lint hook).

## Data flow

1. Place + model → `GET /v1/ensemble?hourly=precipitation&models=<id>&timeformat=unixtime&timezone=auto`
   and `GET /data/<suffix>/static/meta.json` in parallel.
2. `parseRuns` reads the control run and members. Keys are suffixed only in multi-model
   responses, so both forms are accepted.
3. Hour index i covers `[time[i] − 1 h, time[i])`. A window is `[start, end)` over indices.
4. On every input: recount, update text, chart and URL; leeches move silently. On release: start a
   leech every 420 ms. Each one crawls for 2 s; when it reaches its tube, its hammer swings, the bell
   rings and the phone pulses. A leech already in its tube gives a short push instead (0.45 s).
5. Stale or muted: leeches still move; bell and pulses do not.
6. **Ring the jury** first drops every leech (0.75 s), then replays the whole climb. Arrow keys ring
   once, 450 ms after the last press. Pulses wait for `navigator.userActivation.hasBeenActive`.

## Leech animation

- A `Track` is a polyline from the jar floor, up the glass wall and into the neck tube. A pose is
  two arc lengths on it: tail and head.
- `climbPose(p)` splits the climb into n cycles with stride ≤ 0.8 body lengths. Each cycle moves the
  head forward, then the tail. `fallPose(p)` drops the tail with gravity easing and relaxes the body.
- `render.ts` samples 20 points between tail and head, adds a travelling side-to-side wave that grows
  towards the head, and builds a tapered outline (wide tail sucker, narrow head). A stretched leech is
  drawn thinner. Ring creases, two orange dorsal stripes and a sheen line are drawn on top.
- One `requestAnimationFrame` loop drives all 12 leeches and the water surfaces. It pauses while
  the tab is hidden.

## Decisions

- **Default view.** Opens on Whitby at 1 mm and picks the earliest 4-hour window with the most runs at
  or above the amount (`wettestWindow`). The page says the jury chose it; any user choice replaces it.
  The user's window is kept by local day and hour when the place changes.

- **Two tiers, not a ring in perspective.** A ring of 12 always puts pairs of jars at the same
  x position, so side jars hid each other. The back six stand on a raised drum and clear the front six.
- **One model at a time.** ECMWF (51) and GEFS (31) are not pooled; pooling would weight GEFS by
  its member count, which has no meteorological meaning.
- **Clamped jar rounding** (R2.2) so 1 of 51 runs shows one jar, not zero.
- **Stale limit 24 h** (R4) because ECMWF publishes about 8.8 h after initialisation and runs are
  sometimes late (16 h old observed on 3 Dec 2026).
- **The votes chart** shows all N runs, so the 12-jar rounding never hides a run.

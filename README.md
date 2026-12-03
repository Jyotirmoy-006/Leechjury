# The Leech Jury

**Live:** https://leechjury.vercel.app/ (try https://leechjury.vercel.app/?name=Bergen&mm=5 for a wet forecast)

George Merryweather's 1851 Tempest Prognosticator (12 leeches, 1 bell) refilled with today's
ensemble weather runs. Pick a place, drag a window on the week grid, set a rain amount, and the
jury answers "k of N runs". Leeches climb, the bell strikes, and the phone pulses once per jar.

## Run

```
npm install
npm run dev        # http://localhost:5173, also on your LAN for the phone
npm run check      # percent lint + property tests + production build
```

Vibration and audio need HTTPS on a phone, so test the deployed build (or `vite --host` behind a tunnel).
Deploy `dist/` to any static host; on Vercel the Vite preset works with no config.

URL parameters for the demo: `?name=Bergen&mm=5`, `?name=London&lat=51.51&lon=-0.13&model=gfs025`.

## Data (checked 3 Dec 2026)

- Open-Meteo Ensemble API, no key, CORS `*`. Free tier is non-commercial.
- ECMWF IFS ENS: 51 runs (control + 50). NOAA GEFS: 31 runs (control + 30).
- Three calls for Ranchi returned in 366–591 ms from a desktop connection.
- ECMWF runs publish about 8.8 h after initialisation and are sometimes later (16 h old seen on 3 Dec), so the stale limit is 24 h, not 12 h.
- Ranchi in December is dry: every run showed 0 mm for the whole week. Use London or Bergen to show rain.

Weather data by [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0. ECMWF data CC BY 4.0. NOAA GEFS public domain.

## What it does not claim

No accuracy beyond the models, no track record or calibration, no official warning status,
no village-level precision (grid about 25 km), and no evidence that it improves decisions.

## Kiro

- Spec: `.kiro/specs/leech-jury/`
- Steering: `.kiro/steering/` (risk communication, licences, data)
- Hooks: `.kiro/hooks/` (property tests and percent lint on save, full check on stop)

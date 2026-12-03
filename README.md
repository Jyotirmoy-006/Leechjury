# The Leech Jury

**Live:** https://leechjury.vercel.app/ · try [Bergen at 5 mm](https://leechjury.vercel.app/?name=Bergen&mm=5) for a wet week.
**Kiroween 2026 category:** Resurrection.

In 1851 George Merryweather of Whitby kept twelve leeches in pint bottles round a bell. A leech
that climbed into its tube tripped a whalebone and struck the bell; more strikes meant a storm was
more likely. He called them his "jury of philosophical councillors". The government chose
FitzRoy's storm glass instead, and the device was lost.

Today's weather centres run each forecast many times from slightly different starting points.
ECMWF runs 51, NOAA 31. That is a jury too, but the public usually sees one icon or a bare
percentage. The Leech Jury puts the runs back in the bottles. Choose a place, the hours you care
about and the rain that matters, and the jury answers **"34 of 51 runs"**: leeches crawl up into
their tubes, the bell strikes once per jar, and your phone buzzes with each strike.

![Desktop view](docs/desktop.png)

| Leeches mid-climb | Phone |
|---|---|
| ![Apparatus](docs/apparatus.png) | ![Phone](docs/phone.png) |

## What it does

- **Counts runs, not percentages.** Every verdict says "k of N runs" with the model name and the
  run time. There is no `%` anywhere in the interface, and a lint hook enforces that.
- **Shows every juror.** The votes chart draws one bar per run, sorted by rain in your window. Drag
  the line to change the amount.
- **Leeches that crawl like leeches.** Each one follows the crawl cycle of *Hirudo medicinalis*:
  extend with the tail fixed, anchor the head, pull the tail up ([Stern-Tomlinson et al. 1986](https://pubmed.ncbi.nlm.nih.gov/3723440/)).
  When it reaches the tube its wire tightens, its hammer swings and the bell rings.
- **Bell and phone.** The bell is synthesised with Web Audio. On Android the phone pulses once per strike.
- **Honest states.** Stale runs (over 24 h) silence the bell. Missing runs show the real N. A dry
  week says so and suggests a wetter place. A failed request explains itself and offers a retry.
- **Shareable.** The address bar keeps the place, model, amount and window.

## Run it

```
npm install
npm run dev          # http://localhost:5173 (also on your LAN)
npm run check        # percent lint + unit/property tests + production build
npm run test:e2e     # 25 browser tests against a mocked API (uses your installed Chrome)
```

Sound needs one tap first (browser rule). Vibration needs Android Chrome over HTTPS, so test on the live site.

**For judges:** open the live link and press **Ring the jury**. Drag across a few hours in "2. When",
or drag the dashed line in the votes chart. If your city is dry this week, use Bergen or London.

## How it was built with Kiro

See [docs/KIRO.md](docs/KIRO.md). In short: `.kiro/specs/leech-jury/` holds EARS requirements, the
design and the task list. Five steering files hold the rules for risk communication, licences, data,
testing and motion. Three hooks run the property tests and the percent lint when files are saved,
and the whole check plus browser tests before the agent stops.

## Tests

- **23 unit and property tests** (Vitest + fast-check) over counting, jar rounding, thresholds, units,
  staleness, parsing and the leech gait. Each property runs 100 random cases.
- **25 browser tests** (Playwright) with a fixture forecast, so every expected count can be worked out by hand.

## Data and licences

Weather data by [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0 (free API, non-commercial).
ECMWF IFS ENS data © ECMWF, CC BY 4.0. NOAA GEFS data, public domain. Fonts: IM Fell English, SIL OFL 1.1.
Code: MIT. All artwork is hand-written SVG, and the bell sound is synthesised.

## What it does not claim

It claims no accuracy beyond the models, no track record or calibration, no official warning
status and no village-level precision (the grid is about 25 km). There is no evidence yet that it
improves anyone's decisions.

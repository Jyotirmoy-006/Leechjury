# Requirements: Leech Jury

An 1851 storm forecaster (Merryweather's Tempest Prognosticator: 12 leeches, 1 bell) refilled
with today's ensemble weather runs. The user defines an event (at least X mm of rain between
two times) and the jury answers with an exact count of model runs, shown as climbing leeches,
bell strikes and phone pulses.

## Glossary

- **Run**: one member of an ensemble forecast (ECMWF IFS ENS: 51 runs, GFS GEFS: 31 runs).
- **Window**: a contiguous range of forecast hours chosen by the user.
- **Threshold**: the rain total (mm) that a run must reach within the window to count.
- **k**: the number of runs whose window total is at or above the threshold.
- **N**: the number of runs with complete data for the window.
- **Run time**: the initialisation time of the model run, from Open-Meteo metadata.

## R1. Counting

1. WHEN the user sets a window and a threshold, the system SHALL count k as the number of runs
   whose precipitation total within the window is greater than or equal to the threshold.
2. WHEN a run has any missing value inside the window, the system SHALL exclude that run from N.
3. The system SHALL treat each hourly value as the rain that fell during the preceding hour.

## R2. Display of the verdict

1. WHEN k of N runs reach the threshold in the window, the system SHALL show the text "k of N runs"
   together with the threshold, the window, the model name and the run time.
2. WHEN k of N runs reach the threshold, the system SHALL fill `jarsFilled(k, N)` of 12 jars, where
   `jarsFilled` is `round(12k/N)` clamped so that 0 jars fill only when k = 0 and 12 jars fill only
   when k = N. (Plain rounding would show 0 jars for 1 of 51 runs, hiding a real run.)
3. The system SHALL NOT show bare percentages or the phrase "it will rain".
4. IF N is 0 for the window, THEN the system SHALL say that no runs cover the window and fill no jars.

## R3. Bell and pulses

1. WHEN the user releases the timeline or the threshold slider, the system SHALL animate the
   leeches climbing one jar at a time and strike the bell once per filled jar.
2. WHEN the bell strikes AND the device supports vibration, the system SHALL pulse the phone once
   per strike.
3. WHEN a new release happens during a sequence, the system SHALL cancel the old sequence.
4. The bell sound SHALL be synthesised with Web Audio (no audio files).

## R4. Staleness

1. IF the model run is older than 24 hours (now minus run time), THEN the system SHALL show a stale
   banner and silence the bell and the pulses.
   Note: the original brief said 12 h. ECMWF ENS runs publish about 8.8 h after initialisation and
   update every 6 h, but late runs happen: on 3 Dec 2026 the newest ECMWF run was 16 h old. 24 h flags
   a forecast that is a full day behind.
2. IF the run time is unknown, THEN the system SHALL treat the run as stale.

## R5. Missing runs

1. IF fewer runs arrive than the model's expected count, THEN the system SHALL show the actual N
   and the expected count.

## R6. Place and units

1. The system SHALL default to Ranchi and let the user search for any place by name.
2. The system SHALL let the user switch between mm and inches; thresholds are stored in mm.
3. WHEN the location is displayed, the system SHALL show "Weather data by Open-Meteo.com" with a link
   next to it (CC BY 4.0 requirement).

## R7. Honest limits

1. The system SHALL state that it is not an official warning, that it has no track record, and that
   the model grid is roughly 25 km.

## R8. Leech motion (added in round 2)

1. WHEN a leech climbs, the system SHALL animate the crawl cycle of *Hirudo medicinalis*: extend the
   head with the tail sucker fixed, then shorten and pull the tail up (Stern-Tomlinson et al. 1986).
2. During a climb, neither sucker SHALL move backwards, and the body SHALL stay within its stretch limits.
3. WHEN a leech reaches its tube, the system SHALL tighten its wire, swing its hammer and ring the bell.
4. WHEN a leech is released, it SHALL fall back to the floor of its jar, never rising while it falls.
5. IF the user prefers reduced motion, THEN leeches SHALL move straight to their final positions.
6. Every jar, leech and numeral SHALL be visible; no jar may hide another.

## R9. Showing every run (added in round 2)

1. The system SHALL show one bar per run, sorted by window total, with the threshold as a line.
2. WHEN the user drags on that chart, the system SHALL set the threshold to the dragged amount,
   rounded to 0.1 mm below 2 mm, 0.5 mm below 10 mm and 1 mm above.

## R10. Choosing and sharing (added in round 2)

1. WHEN the user taps one hour and then another within 5 s, the system SHALL select the hours between.
2. The address bar SHALL hold the place, model, threshold and window, so a copied link reopens them.
3. Hours that have already ended SHALL NOT be selectable.
4. On narrow screens, WHEN the main verdict is scrolled out of view, the system SHALL pin a short
   "k of N runs" summary with 12 jar marks to the bottom of the screen.

## R11. Failure and empty states (added in round 2)

1. IF the forecast request fails, THEN the system SHALL explain the failure and offer "Try again".
2. IF no run shows 1 mm or more in the whole week, THEN the system SHALL say so and offer wetter places.

## R12. First impression (added in round 3, after the judge review)

1. WHEN the page opens with no settings, the system SHALL show Whitby at 1 mm and choose the earliest
   4-hour future window with the most runs at or above 1 mm, and SHALL say that the jury chose it.
2. WHEN the user presses Ring the jury, every leech SHALL drop to its floor and the climb SHALL replay.
3. The system SHALL NOT call `navigator.vibrate` before the user has tapped or pressed a key.
4. WHEN the user moves the window with arrow keys, the system SHALL ring once, after the keys settle.
5. WHEN the user changes place, the system SHALL keep their window (same local day offset and hour).

## R13. Horror atmosphere (added in round 4, for Kiroween)
- Night theme is the default, with a Daylight toggle. Cobwebs, fog, bats and a rising intro show at night.
- After a user-requested ring with 5 or more jars, thunder and lightning play. At 9 or more, a full storm.
- Flashes stay within WCAG 2.3.1 (at most 2 per second, opacity at most 0.26). Effects can be switched off and are off for reduced motion.
- Effects are decoration only and never state a forecast.

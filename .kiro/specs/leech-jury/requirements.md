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
   update every 6 h, so a fresh ECMWF run is routinely 9–15 h old. 18 h flags a missed update.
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

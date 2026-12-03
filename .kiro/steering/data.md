---
inclusion: always
---

# Data rules

- Source: Open-Meteo Ensemble API, `https://ensemble-api.open-meteo.com/v1/ensemble`, no key.
  The free API is for non-commercial use. CORS is open (`*`), verified 3 Dec 2026.
- Data licence: CC BY 4.0. A link "Weather data by Open-Meteo.com" must appear next to any
  location where data is shown (https://open-meteo.com/en/licence). ECMWF data is CC BY 4.0;
  NOAA GEFS is public domain. Credit both models in the footer.
- Models used: `ecmwf_ifs025` (response suffix `ecmwf_ifs025_ensemble`, control + 50 members = 51)
  and `gfs025` (response suffix `ncep_gefs025`, control + 30 members = 31).
- Precipitation values are the sum over the preceding hour. ECMWF is 3-hourly upstream and
  Open-Meteo spreads it evenly over the hours.
- Run time comes from `https://ensemble-api.open-meteo.com/data/<suffix>/static/meta.json`
  (`last_run_initialisation_time`, unix seconds UTC).
- Individual members are kept for only about 3 days, so no track record is possible. Don't claim one.
- Request `timeformat=unixtime&timezone=auto` and use `utc_offset_seconds` for local display.

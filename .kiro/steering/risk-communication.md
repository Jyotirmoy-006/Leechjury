---
inclusion: always
---

# Risk communication rules

- Always show "k of N runs", the model name and the model run time together. Never show one without the others.
- Never say "it will rain", "rain expected" or anything that states an outcome as certain.
- No bare percentages anywhere in user-facing text. `scripts/lint-percent.mjs` fails on any `%`
  character in `src/ui/**`, so keep arithmetic (modulo etc.) in `src/jury/`.
- Do not claim accuracy, calibration, a track record, better decisions, official warning status,
  or village-level precision (the grid is about 25 km).
- When data is stale or incomplete, say so plainly and show the actual numbers.

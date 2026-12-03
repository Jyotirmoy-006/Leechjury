---
inclusion: always
---

# Testing rules

- Pure logic lives in `src/jury/` and `src/leech/gait.ts` and gets fast-check property tests next to it
  (`*.property.test.ts`). State each property in words in the test name.
- Browser behaviour gets a Playwright test in `e2e/jury.spec.ts`. Never call the real API from a test:
  use `mockApi(page, options)` from `e2e/fixtures.ts`, which also freezes the clock at
  Thu 3 Dec 2026 10:00 UTC and counts `navigator.vibrate` calls.
- Fixture runs are built so the expected answer can be worked out by hand (ECMWF run j has
  j × 0.5 mm per hour on Sat 2–6 pm). Write the arithmetic in a comment next to each expected count.
- Use `data-testid` for anything a test reads. Don't select by CSS class.
- A bug fix starts with a failing test.
- `npm run check` (lint, unit, build) and `npm run test:e2e` must both pass before stopping.

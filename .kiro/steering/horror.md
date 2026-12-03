---
inclusion: fileMatch
fileMatchPattern: "src/fx/**,src/styles.css"
---

# Horror atmosphere rules

- Effects are decoration only: `aria-hidden`, `pointer-events: none`, never carry information.
- Night is the default theme. Effects show at night only, and are off under `prefers-reduced-motion`.
- The storm depends only on the jar count (`distant` at 5 or more, `storm` at 9 or more).
- Play the storm only after a user-requested ring. Never on load, never when stale, never twice within `MIN_GAP_MS`.
- Flashes follow WCAG 2.3.1: at most 2 flashes in any second, opacity capped at 0.26. `storm.property.test.ts` enforces this.
- The UI never says a storm is coming. The jury reports runs, not predictions.
- No `%` character in `src/ui` or `src/fx` (see `scripts/lint-percent.mjs`).

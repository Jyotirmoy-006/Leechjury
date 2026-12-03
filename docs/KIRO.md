# How Kiro was used to build the Leech Jury

The Leech Jury was built in Kiro over two rounds, using specs, steering files, hooks and agent-driven
browser testing. Everything referred to here is in the `.kiro/` folder of this repo.

## 1. Spec first: `.kiro/specs/leech-jury/`

**requirements.md** has EARS-style requirements in eleven groups, R1 to R11. Several came straight
from checking the real API before writing code:

- *R1.2:* a run with any missing hour in the window is excluded from N. Open-Meteo returns `null`
  for hours a model doesn't cover.
- *R2.2:* the jar formula. The brief said `round(12k/N)`, but that shows 0 jars for 1 of 51 runs, which
  breaks the rule "0 jars only when k = 0". The spec clamps it, and a property test enforces it.
- *R4:* the stale limit. The brief said 12 h. Run metadata showed ECMWF ENS publishing about 8.8 h
  after initialisation, and on 3 Dec 2026 the newest run was already 16 h old. A 12 h limit would
  have muted the bell for half of every day. The spec records the change, the reason and the date.
- *R8:* leech motion follows a published study of how the medicinal leech crawls. Its guarantees
  ("suckers never move backwards") became property tests.

**design.md** maps every module to the test that covers it and records the design decisions with
reasons. Examples: two tiers instead of a ring, because a ring of 12 always hides pairs of jars; one
model at a time instead of pooling.

**tasks.md** is the task list. Round 2's tasks list the bugs the browser tests found.

## 2. Steering: `.kiro/steering/`

| File | Inclusion | What it enforces |
|---|---|---|
| `risk-communication.md` | always | Always "k of N runs" with model and run time. Never "it will rain". No bare percentages. No claims of accuracy, track record or official status. |
| `data.md` | always | API endpoints, member counts, key formats, hourly semantics, CC BY 4.0 attribution placement. |
| `licence.md` | always | Original SVG art only, synthesised audio, OFL fonts, allowed dependency licences. |
| `testing.md` | always | Property tests for pure logic, Playwright with `mockApi` for behaviour, test ids, a failing test before every fix. |
| `motion.md` | `src/{ui,leech}/**` | One animation loop, gait guarantees, sound tied to the moment a leech arrives, reduced motion. |

Steering changed what got built. Because of the risk-communication rule, the verdict always names
the model and run time. It also led to the votes chart, which shows every run, so the 12-jar
rounding never hides a juror.

## 3. Hooks: `.kiro/hooks/`

| Hook | Trigger | Action |
|---|---|---|
| `jury-property-tests` | PostFileSave on `src/jury/**` | `vitest --run src/jury` |
| `ui-no-bare-percent` | PostFileSave on `src/ui/**` | `scripts/lint-percent.mjs` fails on any `%` |
| `stop-full-check` | Stop | `npm run check && npm run test:e2e`; a failure keeps the agent working |

The percent lint (the same script the save hook runs, also part of `npm run check`) caught two `%` characters the agent wrote in round 2: an SVG `startOffset: '50%'` and
a modulo in a random seed. Neither was user-facing, but the rule is strict, so both were rewritten.

## 4. Property-based testing (fast-check)

- The count doesn't change when runs are reordered.
- Raising the threshold never raises the count.
- Widening the window never lowers it.
- Jars: 0 only when k = 0, 12 only when k = N, always within one jar of 12k/N.
- mm ↔ inch round trip.
- The stale flag is set exactly when run age exceeds the limit.
- `parseRuns` handles both suffixed (multi-model) and unsuffixed (single-model) responses.
- Leech gait: starts and ends straight, suckers never move backwards, stretch stays within limits, and a falling leech never rises.

## 5. Agent-driven browser testing

In round 2 the agent wrote 25 Playwright tests. They run against a fixture forecast and a frozen
clock, so every expected count can be worked out by hand. Testing (live probes and browser tests)
found these problems:

1. **Zero runs parsed.** Single-model API responses drop the model suffix from keys. Found by
   probing the live API, fixed, and now covered by a property test.
2. **Hidden jars.** The original ring layout put side jars behind each other. A test now checks
   that the middle of every leech is the top element at its point. The fix was the two-tier plinth.
3. **No way back from an outage.** A failed request left a dead end. It now offers "Try again".
4. **A blank first impression.** Ranchi in December is dry, so a judge would see 0 jars and silence.
   It now says so and offers wetter places.
5. **Strike counting.** Counting `navigator.vibrate` calls confirmed one pulse per jar, and none when muted or stale. It also showed that the opening sequence keeps striking for about 6 s after load, so the tests wait for it to finish.

## 6. Research done through Kiro

- Probed the Open-Meteo API: CORS, member counts, latency, metadata endpoint and publication lag.
- Read the Open-Meteo licence for the exact attribution wording and placement.
- Read the Tempest Prognosticator history (12 pint bottles, whalebone triggers, Indian-temple
  styling) and leech locomotion studies, which shaped the art and the crawl.

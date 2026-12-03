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
| `jury-property-tests` | PostFileSave on `src/jury/**` or `src/leech/**` | `vitest --run src/jury src/leech` |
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

In rounds 2 and 3 the agent wrote 30 Playwright tests. They run against a fixture forecast and a frozen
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

## 6. Round 3: an independent judge, then fixes

A separate Kiro sub-agent, with a clean context and instructions not to edit the repo, judged the
build against the Kiroween criteria. It drove Chrome, took desktop and phone screenshots, and
returned a prioritised list. It scored the project 7.0/10. Each fix below has a browser test:

| Finding | Fix | Test |
|---|---|---|
| "Ring the jury" only twitched the leeches; the climb was never seen with sound | Ring drops every leech, then replays the climb | `fills the right number of jars…` checks 0, then 11 climbed |
| The default place was dry, so the first screen was silent | Opens on Whitby, where the device stood, picks the 4 hours the most runs flag, and says so | `with no settings the jury picks the wettest 4 hours…` |
| The phone tried to vibrate before any tap (console error) | Pulses wait for user activation | opening climb gives 0 pulses; Ring gives 11 |
| Arrow keys rang the bell on every press | Rings once after the keys settle | `holding an arrow key rings once…` (exactly 7 pulses) |
| Changing place reset your hours | Keeps the window by local day and hour | `changing place keeps the hours you chose` |
| An HTML error page leaked a raw `JSON.parse` error | Content-type check, readable message | `an HTML error page becomes a readable message` |
| Model buttons had `role=radio` but no arrow keys | Roving tabindex and arrow keys | `arrow keys move between the two models` |
| Old-style IM Fell figures made "5 mm" read like "3 mm" | Numbers set in EB Garamond lining figures | screenshots |
| Phone grid cells were 10 px wide | 12 hours per row on phones (about 23 × 34 px) | `two taps on a phone pick the window` |
| Hook `timeout` sat inside `action` | Moved to the hook level. A second sub-agent checked the official Kiro hook schema, which lists `hooks[].timeout` in seconds with a 60 s default | — |

The fixes also tripped the percent lint once more: a `%` (modulo) in the timeline. Following the
steering rule, that arithmetic moved to `src/jury/time.ts` (`isTickHour`).

One test caught a problem in the harness rather than the app. Playwright's `page.evaluate`
counts as a user gesture in Chrome, which hid the vibration bug. The fixture now reports activation
only after a trusted pointer or key event.

## 7. Research done through Kiro

- Probed the Open-Meteo API: CORS, member counts, latency, metadata endpoint and publication lag.
- Read the Open-Meteo licence for the exact attribution wording and placement.
- Read the Tempest Prognosticator history (12 pint bottles, whalebone triggers, Indian-temple
  styling) and leech locomotion studies, which shaped the art and the crawl.

## Round 4: horror for Kiroween

The storm schedule in src/fx/storm.ts is pure, so property tests check the WCAG 2.3.1 flash limit (at most 2 flashes per second, opacity at most 0.26). steering/horror.md records the rules. The percent lint now covers src/fx, and it caught a modulo operation again.

# Resilience, Performance and Parity

#### When to use this file
In `deep` runs, and in `standard` when the logs show console or network errors, slow steps or parity differences
(FULL-AUDIT.md profiles). Auditor `perf` uses only `playwright-cli` `console`, `requests` and `eval` (the slow-requests
eval in `prompts/lens.txt`, next to this file), in its own guarded session. Other browser tools (chrome-devtools,
Lighthouse) run outside the guard and the saved session, so they are not used.

## Core discipline (include in every agent prompt for this domain)
- Measure; don't guess. Time an action and its wait inside one `run-code` call (see "Timing" in `prompts/lens.txt`); the
  gap between two separate CLI calls is about 700 ms of overhead. Results from a dev build are indicative only: report
  them as `needs_validation` unless measured on a production build. Every session starts with an empty browser cache, so
  measure a first and a repeat visit. Use the navigation-timing `eval` from there (it leaves out the URL), and read LCP
  and CLS from a `PerformanceObserver` in `eval`. Record the environment and whether the network was throttled.
- Never stress, flood or loop requests. Use one normal run per measurement.
- Every point is tied to the journey step where it was felt.

## Classes
- **Perceived speed**: journey steps over 1 s with no feedback, or over 3 s in any case; LCP over
  2.5 s; layout shift (CLS over 0.1) moving targets under the cursor, or a link into a long page landing in the wrong
  place on a first visit because the pictures above it take up no space until they load; slow responses to input (INP).
- **Errors in the flow**: uncaught console errors, 4xx or 5xx on journey requests, failed assets
  (fonts, images, scripts), and whether the UI tells the user about each one.
- **Slow and flaky network**: under the phone lens's throttle (the line under `{{#mobile}}` in `prompts/lens.txt`), flows still
  finish, spinners resolve and nothing double-submits. Try offline mid-flow (`network-state-set offline`, act, then
  `network-state-set online`; in a throttled session, that line with offline:true) and check whether input survives. Local only.
- **State robustness**: refresh, back or forward, two tabs, and an expired session in the middle of a flow (fill in the
  form, `cookie-clear`, then, only where you may submit forms, save without reloading; if you are still logged in, also
  `localstorage-clear` and `sessionstorage-clear`; never log out; get back in with `state-load` of your `-back.json`
  file). Is data lost, duplicated or silently stale?
- **Local vs staging parity**: the same job gives the same outcome, content, errors and rough timing.
  Divergence is reported per job and step, with both observations.

## Validation rules
- Real-world speed for real users (field data) is `needs_validation` unless measured here. Lab numbers are
  stated as lab numbers.
- A parity difference in **outcome**, compared up to the same stop point on both environments, is `high`; a difference
  only in timing is `medium` or lower.

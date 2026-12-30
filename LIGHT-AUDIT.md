# Light audit

One persona agent does one job in the running app, you look at its evidence, and the user gets a one-page report.
Nobody repeats what the agent found, so nothing in it is **confirmed**: no severities, no `findings.json`, no
"N problems found". Everything in SKILL.md "Execution safety" applies. When the user wants several jobs or personas, two
addresses compared, or earlier findings checked again, that is a full audit (`quick` is the smallest).

1. **Set up** as in FULL-AUDIT.md, "Full audit setup", with one URL and the folder `~/ux-audit/<app-name>/light-<N>` instead
   of `run-<N>` (a full audit then doesn't take it for an earlier run). In `run-metadata.json`, `profile` is `"light"`,
   `focus` the job's name, `agent_cap` 1, `companions` `[]`, and `own_model` is what the agent runs on too.
   Write no ledger and no `app-map.md`.
2. **Choose the job**: the flow the user named, else the one the app exists for. Find out what RECONNAISSANCE.md, Phase 1,
   says about jobs (step 1), roles (2), pages not to open (3), service safety (5) and the login (7), for this job only.
   `jobs.json` holds just this job, with `core: true`. If it needs a record that isn't there, get one as `needs` and
   `records` in step 1 say.
3. **Choose the persona**: `first-timer`, unless the user has somebody else in mind: `mobile` (phone), `a11y` (keyboard or
   screen reader), `expert` (daily use), `breaker` (edge cases), `agent` (AI assistant).
4. **Say what you'll do** in one message: the job, the persona, where it stops, what it may save, and that nobody will check
   the result. This replaces the plan gate: wait only for what the user alone can answer (is every service local uses a
   test one, may it save, the login) and hasn't. With no one to ask, set `writes` to `none` and go on.
5. **Send the agent**: `node <skill-dir>/build-prompts.cjs <output-dir> lens-<lens>-<role>-w1` prints the line to send it.
   If it leaves no usable `result.json`, send it once more as `-w1r1`; if that fails too, set `run_status` to
   `incomplete`, and tell the user why instead of writing a report.
6. **Look at the evidence.** Compare its last steps and screenshots with the job's `end_state`: that decides the result, not
   what the agent says. Open the evidence of every candidate, and drop each one that it doesn't show or that the guard,
   the tools or the agent itself caused. Join those with one cause. With source, find the cause and the `file:line`.
   Read its `polish` notes too: one that breaks a WCAG A or AA criterion becomes a row, the rest go under "Small things".
7. **Write `REPORT.md`** from the template below, in plain English: at most 10 rows, first what stopped the job, then what
   loses or falsifies data, then what slows people down. Effort: `S` a text, a style or a few lines in one place,
   `M` the behavior of one component or screen, with its server code, `L` several screens, a new one, or stored data that
   has to be converted. Whether people understand or want something is a question for them: put it under "Not tested".
   Write "a customer's name", never the name itself.
8. **Finish**: set `run_status` to `complete`, run `node <skill-dir>/validate.cjs --scan-text <output-dir>` until it passes
   (FULL-AUDIT.md, workflow step 6), and clean up (SKILL.md, "Execution safety"). Tell the user the result, the first
   three rows, that nobody checked them, and where the report is. Offer a `quick` audit if they want them checked.

```markdown
# Light usability check: <app>

> **Not independently checked.** One AI agent did one job once, as <persona in words>. Nobody repeated what it found, so
> each point is a lead to look at, not a confirmed problem. No real users took part.

<date>, <url> (<env>). Job: <name>. Result: **<done | done, with trouble | gave up | failed: it looked done, but … | not finished: …>**

<2 or 3 sentences: how it went, and what to look at first>

## What to look at, in this order

| | Problem | Where | Suggested fix | Effort |
|---|---|---|---|---|
| 1 | **<what goes wrong for people>.** <what the agent did and saw> ([picture](agents/…/….png)) | <path, element> | <the smallest change> (`<file:line>`) | S |

<"Nothing stood out. One agent getting through doesn't show that people will." when there is no row>
Nobody has tried these fixes. Effort is an estimate<, a rough one: nobody saw the code>.

## Small things

- <the other `polish` notes, one line each; leave the section out if there are none>

## What went well

- <seen in the log; leave the section out if nothing stood out>

## Not tested

- Every other job, and every other kind of user
- <what comes after the stop point; what only real users can answer; other limits of this run>

## What the test left behind

<everything whose name starts with `<run-tag>-`, and what the log calls `created-unnamed`; or "Nothing was saved.">

Made with <the line in `versions.json`>, <`browser`>, on <`own_model`>.
```

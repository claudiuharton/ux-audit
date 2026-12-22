# Validation, Structured Output and Reporting

### Phase 4: Independently validate every candidate

Copy a saved session file for each planned verifier now, and check the files still work (RECONNAISSANCE.md,
step 7); the user logs in again only for expired ones.

**Grouping.**
- Make one verifier per **lens × role** that has candidates. It re-runs that lens's jobs and checks that
  lens's candidates.
- An auditor candidate in the a11y domain goes to the a11y verifier (keyboard only), journey or not.
- Another auditor candidate tied to a journey step joins the verifier of that step's lens; one with `journey: null` joins the verifier whose jobs pass its screen. If no job passes
  that screen, it goes to an `a11y`-style verifier whose "job" is to reach the screen from the home page.
- A `parity` group's verifier runs Step 1 with the parity prompt (two sessions, `guard-parity.js`) instead of a lens row;
  every other verifier runs `guard.js`.
- Split a group of more than 10 candidates (the recount in FULL-AUDIT.md, "Planned agents", covers the extra
  verifiers). The second verifier re-runs only the jobs
  its candidates come from.
- Stay within the planned verifiers. If they don't stretch, prioritize candidates from failed
  and abandoned jobs, then high confusion, and mark the rest incomplete.
- A verifier must not have found any of the candidates it checks. Prior confirmed findings on unchanged
  screens come here as regression checks.

**Blindness by timing and instruction.** Each verifier starts with only Step 1 and is told not to read
anything outside its own folder. The candidates are written to `<output-dir>/verify-inputs/<agent-id>.json`
**only after** the verifier replies `BLIND-DONE`, so they can't leak early; other agents' logs are on disk, so
the instruction matters too. Then the parent continues the same agent with SendMessage, sending Step 2. If the
harness can't continue an agent (no SendMessage), send a NEW agent under the same agent ID whose prompt is
the Step 1 text (header, SETUP, LOOK FIRST, RULES, SCREEN IDS and STEP LOG blocks, marked "already run: do not repeat the
jobs") followed by Step 2: it reuses the still-open session by passing the same
`-s=ux-<run-tag>-<agent-id>` (never the `attach` command) and reads that
verifier's `steps.jsonl` as its own blind run. If the session is gone, it opens a fresh one with the lens SETUP (guard first). The input file
holds each candidate's fingerprint, title, domain, heuristic, wcag, screen, element, journey, expected,
observed, effect, needs_fresh_state, conditions, evidence paths, root cause, `found_by` and, for a regression check, `prior`. It leaves out the finders' fix
hints. It also gives each job's end state, so the verifier can tell a job that failed from one that only looked unfinished.

#### Verifier prompt, Step 1 (the first message)

```text
You are {{agent-id}}, an independent verifier in a usability audit.
STEP 1: BLIND RUN. Do these jobs yourself as the {{lens}} lens: {{lens row from JOURNEYS.md}}.
JOBS, in order (ID, situation, stop point, step limit{{expert and parity: , shortest path}}):
{{the lens agent's JOBS lines, word for word, so without the end states}}
Use exactly the lens agent's instructions, copied below, with your own agent ID, folder ({{agent-dir}}) and auth file ({{auth file}}; a parity verifier gets both the `-a` and `-b` files).
{{SETUP, LOOK FIRST (if that lens has it), RULES, SCREEN IDS and STEP LOG blocks from the lens prompt, filled in for
this verifier, with that lens's limits}}
During this step read nothing outside {{agent-dir}} (state-load the auth file, never open it; the guard and scan scripts excepted): not screens.md, the ledger, or other
agents' folders. Keep your browser session OPEN. When every job is done, reply with exactly: BLIND-DONE
```

#### Verifier prompt, Step 2 (continued with SendMessage)

```text
STEP 2: CHECK. You may now also read {{output-dir}}/verify-inputs/{{agent-id}}.json, the example records in
{{skill-dir}}/report-schema.json ("examples"), and the "- **class**" names in {{skill-dir}}/{{companions}}.md.
Still write only inside {{agent-dir}}. If your session is gone (sessions close after an idle hour), open it again
with SETUP, guard first. For each candidate, try to reproduce it in your
open session AND try equally hard to disprove it. First recreate each candidate's "conditions" (resize,
set-forced-colors, set-reduced-motion, set-contrast, color filter with run-code
--filename={{skill-dir}}/checks/color-filter.js (run again to turn it off), network-state-set offline), and reset them
afterwards. You may view the screenshots you save. Take a screenshot of each decisive state with
--filename={{agent-dir}}/<fingerprint-slug>.png. Then decide:
- confirmed: you observed the effect yourself. For a confusion-only candidate (nothing failed, nothing was
  wrong), confirm only if your blind run ALSO rated the SAME screen and element >= 3, or failed there.
  Otherwise use needs_validation.
  A needs_fresh_state candidate needs empty or first-use data. If your account isn't fresh, use
  needs_validation with blocker "needs a fresh account". A regression check of a finding the previous run
  confirmed can only end confirmed (still-open) or rejected (fixed, because you saw it work): if you can't
  settle it now, return no record for it and say why; the parent then marks the run incomplete, never "fixed".
- needs_validation: plausible, but only real users, real assistive technology, real devices, a production
  build or field data can settle it. Name the exact blocker and give a validation_plan
  ([{method, participants, task, success_signal}]).
- rejected: doesn't reproduce, was caused by an agent (for example a mistyped command or a guessed URL), or is
  pure taste. Give the reason. A regression check that no longer reproduces is rejected with prior "fixed".
For confirmed only:
- severity, using these anchors and caps: {{severity anchors from SKILL.md}}
- priority_rationale;
- reproduction steps;
- root_cause: the cause in one sentence (copy the input's root cause when it has one);
- heuristic: copy the input's; if it has none, pick the closest "<FILE>.md#<class>" from the companion files;
- the smallest specific fix, by screen and element (you don't read source; the parent adds file:line);
- wcag criteria for domain a11y, as a list; omit wcag for other domains rather than null;
- a timing problem measured on a dev build stays needs_validation (blocker "dev build");
- no prior field unless the input has one;
- at least one evidence ref to a FILE you wrote in agents/{{agent-id}}/ (your steps.jsonl#<job>/<step> or a
  screenshot).
Copy found_by unchanged. Evidence refs are relative to {{output-dir}}.
Close your session, then reply with ONLY a JSON array of final records shaped like report-schema.json, with
verified_by "{{agent-id}}".
```

The parent rejects any record whose `verified_by` is in its `found_by`. A malformed result goes to a new
verifier if a planned one is left. Candidates still unverified at the end stay out of `findings.json`, and the
run becomes `incomplete`.

### Phase 5: Write and validate `findings.json`

Write every final record to `findings.json` following [report-schema.json](report-schema.json). Set `fix` from
the auditor's `root_causes` entry for that fingerprint (its `fix` and `location`), since only auditors read
the source; keep the verifier's fix, with `location: null`, only when no auditor gave one. Copy the candidate's `conditions` into the record. Journey units
keep status `candidate`; the verdicts live in `findings.json`. Then run:

```bash
node <skill-dir>/validate.cjs <output-dir>/findings.json --ledger <output-dir>/coverage-ledger.json --complete
```

With a previous run, add `--prior <previous run>/findings.json`: a `still-open` record must name a finding that
run confirmed.

The validator checks:
- every evidence ref is a real file under the output folder;
- confirmed findings carry a file the verifier itself wrote;
- the verifier is independent of the finders;
- heuristics name real companion classes;
- `a11y` findings cite WCAG;
- the no-journey severity cap;
- every journey link matches a journey unit that ran;
- ledger states;
- with `--complete`:
  - no unit is still planned;
  - at least one journey unit ran;
  - every ledger fingerprint has a record, and every confirmed or needs_validation record appears in the
    ledger.

Fix every error. An incomplete run validates without `--complete` and sets `run_status: "incomplete"`.

### Phase 6: Write the reports from the final records

The prose never changes a verdict, severity or blocker from `findings.json`.

#### `REPORT.md`
1. **Run**: app, environments, build type, profile, scope and focus, agents used vs the cap, source ref,
   prior-run use, lenses and auditors used, rubric files that were missing, whether local counted as staging,
   and the staging writes approved. A `quick`, scoped, capped or incomplete run says plainly that it is
   partial.
2. **Summary**: 3–5 sentences on how well the app serves its users' jobs today.
3. **Jobs × lenses matrix**: ✅ done · ⚠️ done with friction · ⏸ stopped before commit · ❌ failed or gave up ·
   — not run.
4. **Findings table**: severity, title, screen, the lenses affected, a one-line effect.
5. **Each confirmed finding**: what happened (expected vs observed), the lenses and journey step, the root
   cause, evidence (screenshot paths), conditions, reproduction steps, priority rationale, the fix and its location.
6. **Journey maps**: per job, a table of steps × lenses with the confusion score per cell, ❌ where a lens gave
   up, and the blind verifier's score where there is one.
7. **Local vs staging parity** (when a second URL was given).
8. **Accessibility summary**: WCAG criteria that failed, with the elements, and what still needs testing with
   a real screen reader.
9. **Polish backlog**: `polish` notes from `notes.json`, grouped by screen.
10. **Fixed / still open / new** from `prior` (when a prior run exists).
11. **Coverage**: unit counts by status, deferred items with their reasons, screens in `app-map.md` that no
    journey reached, and (in `deep`) the critic's result. A lens
    succeeding is weak evidence that a screen is clean.
12. **Limits** (and the test records to delete: every record named with this run's tag `<run-tag>-`, by kind, plus any `created-unnamed` ones): the lenses are extreme probes, not your population; AI users finish tasks more easily than
    people; the off-host guard turns off the browser cache, so every page load is a cold load and
    repeat-visit speed is not measured; all lenses come from one model, so their judgments move together, and several lenses agreeing
    is not independent evidence; timings from a dev build are indicative only; service and shared workers were switched off; requests Chrome sends
    itself (speculative prefetch, WebRTC, worker WebSockets) were outside the guard, WebSocketStream and WebTransport
    were off, and script-written popups may have lacked styles and images; upload times weren't measured; a
    run without a login (`no_login`) covers logged-out screens only; and any locale or device emulation used. Confirm the top findings with real users (see
    NEEDS-VALIDATION.md).

#### `FINDINGS-DETAIL.md`
For every confirmed medium, high or critical finding: the full reproduction, step-log excerpts from the finder
and the verifier, every screenshot, the auditor's root cause, the WCAG criteria, the fix with its location,
and a test that would catch a regression (for example a Playwright assertion or a keyboard-path check).

#### `NEEDS-VALIDATION.md`
A real-user test plan. For each `needs_validation` record give the hypothesis, the evidence so far, the
blocker, the method, the participants, the task script and the success signal. Add the top 5 confirmed
findings as "confirm with real users". Keep it to one session's worth of work.

Keep the report in proportion to the evidence. A clean run can have zero confirmed findings; say so, along
with the coverage limits.

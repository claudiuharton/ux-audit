# Journey Waves

Contents: Phase 2 · Lenses · Locale for the `mobile` lens · The agents' instructions · Candidate gate · Structured lens
result · Parent consolidation and ledger update · Coverage critic

### Phase 2: Lens agents work through the jobs (in `deep`, then a coverage critic runs)

Send one agent per **lens × role** on the primary environment (ID `lens-<lens>-<role>-w<n>`), at most 6 at once, the
next as soon as one is done (one by one on a shared account that keeps what they change: RECONNAISSANCE.md step 2). Each
gets its role's jobs for the profile (core jobs, or all jobs in `deep`) and its own `auth/<agent-id>.json`. With a
second URL, also send one `parity` agent per role.

## Lenses

The lenses are deliberately extreme: they hunt for problems and don't stand in for your user population.

| lens | Lens | Open flags | Gives up after |
|---|---|---|---|
| `first-timer` | Has never seen the app or its docs. Takes labels literally. |  | 3 tries, 4× the path |
| `expert` | Uses this app every day, under time pressure, and knows the shortest path for each job. Wants the fewest steps, uses the keyboard and search, hates pointless confirmations and re-entering data. Any step or retyping the job doesn't need is friction. |  | 3 tries, 3× the path |
| `mobile` | Uses a small, cheap phone in dark mode on a slow network, one-handed, with interruptions: reloads and goes back mid-flow. Never opens new tabs (the throttle covers only the first tab). | `--device="iPhone SE (3rd gen)"` (375×667), plus throttling and `set-color-scheme dark`. If the app ships more than one locale, `--config={{output-dir}}/locale.json` (below) replaces the usual config | 4 tries, 4× the path |
| `a11y` | Keyboard only, reading the page as a screen reader would: judges only from what `checks/ax-tree.js` prints; still takes the evidence screenshots the STEP LOG asks for. (The a11y auditor sweeps forced colors, contrast, zoom and color blindness later.) |  | 4 tries, 4× the path |
| `agent` | An AI assistant doing the job for its user. Works from the accessibility snapshot only: clicks and types by ref and reads the page's own text. Never views an image, forces a click, runs a script on the page or guesses an address. Its candidates have domain `agent`. |  | 3 tries, 3× the path |
| `breaker` | Edge cases: invalid, empty, very long and unicode input, valid input written another way (1,200.50, O'Brien, a space at the end), double submit, back button, refresh mid-flow, two tabs, a save that fails, an expired session. |  | 6 tries, 10× the path |
| `parity` | No persona: does each job on both addresses by its shortest path and compares every screen on it in full. Runs only with a second URL. |  | 6 tries, 10× the path |

**Gives up after** sets two limits: failed tries in a row at one step, and steps in the whole job as a multiple of its
shortest path (never fewer than 10): a `first-timer` gets 20 steps for a job whose path is 5. These numbers are a
starting point: raise them if lenses give up on jobs that people finish.

### Locale for the `mobile` lens

When the app ships more than one locale, the parent writes `<output-dir>/locale.json` before Phase 2, with a
right-to-left locale if one ships, otherwise the one with the longest strings (often German):
`{"browser": {"launchOptions": {"ignoreDefaultArgs": ["--disable-back-forward-cache"]}, "contextOptions": {"locale": "ar-EG"}}}`
(the first part is `checks/browser.json`, which lets Back restore a page the way real browsers do). Name the locale in
the report's run section. If the app has a login, first open it once with this file and that lens's saved login: when the text
isn't in that language, the app takes it from the account or the login. Then delete `locale.json` and write in `notes` which
language alone was tried.

## The agents' instructions

Never write them by hand: a rule that gets lost on the way is a safeguard that is gone. The templates are in `prompts/`,
and you don't need to read them. Run

```bash
node <skill-dir>/build-prompts.cjs <output-dir> lens-first-timer-member-w1 lens-a11y-member-w1
```

It reads `run-metadata.json` and `jobs.json`, writes `agents/<id>/prompt.md` for each agent, and prints the one line to
send it. It works out the step limits, leaves the end states out (real users aren't told them either), marks the agent's
units in the ledger `in_progress`, and stops when something is missing. Agents with the role `anon` start logged out.

A `lens-parity-<role>-w<n>` agent gets the same prompt with a TWO SESSIONS block instead of a persona. It writes nothing,
on local too, unless agents may save on both. Its journey units are `journey:<job>:parity:<role>:both`, with `outcome` for
the first address and `b_outcome` for the second.

## Candidate gate

```text
1. A candidate needs a lens, a job and step (or journey null), a screen ID and element, expected vs
   observed, and an effect: failed, wrong result, gave up, confusion >= 3, excluded, typed input or
   saved data lost, something deleted, sent or overwritten in one click with no confirmation or undo,
   slow without feedback, a paid or consent choice made for the user or pressure to say yes, or (expert
   lens) steps or retyping the job doesn't need. The report prints your texts as they are, evidence descriptions
   too, for an owner who never saw this audit: plain words, no scores, labels, selectors or agent names.
   Write "a customer's name", never the name, email address, phone number or street the screen shows, the
   test account's included. Quote a button or text that isn't English with its meaning: 'Verschieben' (move).
   "title" and "effect" say what goes wrong for people ("People send invoices with the wrong due date and
   don't notice"), in general: the reader doesn't know the names and events of your job. A review or confirmation before something irreversible, paid or
   sent to others is needed, but not for a message or comment the person has just typed.
2. Evidence must be yours and on disk. Refs are relative to the output folder:
   agents/<your-id>/steps.jsonl#<job>/<step> (auditors: notes.md), screenshots, snapshots or scan output,
   but nothing under pw/, which gets deleted.
3. Don't inflate: confusion 3 is friction, not a blocker; one console error is not a broken flow; a scan
   hit off the job's path is not a journey blocker; slowness on a dev build is not proven slowness
   (this app's build: {{build}}).
4. Comprehension, preference or trust questions that you didn't actually fail on are
   proposed_verdict "needs_validation". A promise, label or link that isn't true
   of the app is a wrong result, not a question: propose "confirmed".
5. Taste or checklist points with no effect go under "polish", not "candidates". What breaks a WCAG criterion of level
   A or AA is a candidate, however small.
6. Fingerprint = <screen-id>:<element-slug>:<problem-slug>, for example
   S-invoices-new:due-date:swaps-day-and-month. One root cause gets one fingerprint in all
   your jobs. No step numbers, agent names or severities in it.
7. Lenses: a scan hit is not a candidate by itself; the a11y auditor confirms scan files. Auditors: confirm a
   scan hit first, then make one candidate per rule per screen, listing every element
   in "observed".
8. If the problem only shows with empty or first-use data (empty states, onboarding), set
   "needs_fresh_state": true. "conditions" names only what the problem needs beyond a normal visit (a size,
   a theme, offline), not a screen reader, which no agent uses, nor how you happened to be set up; otherwise it is "default".
   The report prints it after "seen in this case:", so use plain words.
9. Before reporting that a setting or saved change has no effect, leave the screen, open it again and look.
   Many apps read settings only when a screen opens.
10. Return an empty candidates array when nothing passes this gate.
```

## Structured lens result

```json
{
  "agent_id": "lens-first-timer-member-w1",
  "units": [
    {"coverage_id": "journey:J-create-invoice:first-timer:member:local",
     "outcome": "done|done-with-friction|done-stopped-before-commit|failed|gave-up|blocked",
     "steps": 7, "worst_confusion": 4,
     "evidence": ["agents/lens-first-timer-member-w1/steps.jsonl"],
     "fingerprints": ["S-invoices-new:due-date:swaps-day-and-month"],
     "unresolved": []}
  ],
  "candidates": [
    {"fingerprint": "S-invoices-new:due-date:swaps-day-and-month",
     "proposed_verdict": "confirmed|needs_validation",
     "title": "A typed due date is saved as another day",
     "domain": "ux|a11y|craft|content|motion|perf|responsive|parity|agent",
     "screen": {"id": "S-invoices-new", "url": "/invoices/new", "state": "form, filled in"},
     "element": "Due date field",
     "journey": {"job": "J-create-invoice", "step": 3, "lenses": ["first-timer"]},
     "expected": "…", "observed": "…", "effect": "…",
     "needs_fresh_state": false,
     "conditions": "default | e.g. a window 320 pixels wide; high-contrast colors; no network",
     "evidence": [{"kind": "step_log|screenshot|snapshot|scan|console|network|audit", "ref": "agents/lens-first-timer-member-w1/steps.jsonl#J-create-invoice/3", "description": "…"}]}
  ],
  "polish": ["S-…: one-line observation"],
  "in_my_own_words": "2–4 sentences as this user: how it felt, what you'd tell a friend."
}
```

Lens agents give no heuristic and no severity. `failed` and `gave-up` **must** have a candidate, listed in the unit's
`fingerprints`. `blocked` means the environment stopped the agent (app down, missing data, expired login), not the user
experience. It goes in `unresolved`, and its evidence may be empty.

## Parent consolidation and ledger update

In this phase and the next two, once all its agents have replied (until then they may still change their
`result.json`), run:

```bash
node <skill-dir>/merge-results.cjs <output-dir>
```

It copies the agents' `result.json` files into `candidates.json` (every problem once, with all who reported it in
`found_by`, plus the earlier run's open findings), `coverage-ledger.json` and `notes.json`, and prints what is
malformed, missing or still yours to do. It only adds, so your own edits stay. Then do what takes judgment:
- **End states**, which the personas never saw. Compare each job's last steps and screenshots with its end state in `jobs.json`,
  and correct `outcome` (and `b_outcome` of a comparison) in the ledger, never the agent's log:
  - `done` or `done-with-friction` without reaching it counts as `failed`: the user wrongly believes the job is done.
    Add a candidate from that step's evidence, with the lens agent in `found_by` and its job, step and lens in
    `journey`. An end state with something wrong in it (saved twice, the wrong amount, undone by the app later) isn't
    reached, unless the user noticed and put it right: that is `done-with-friction`, and so is a right result that another page
    shows wrongly.
  - `gave-up` after reaching it counts as `done-with-friction`: the job worked, but the app never said so. Keep its
    candidates. A keyboard-only agent that got there with the mouse hasn't reached it.
- **Duplicates.** Merge candidates that tell of the same problem with the same root cause, on one screen or several
  (different problems that one change would fix stay apart and get `part_of` in Phase 5): put the duplicate's
  fingerprint in the `also` list of the record that stays (the earlier run's if there is one, else the one that tells it
  best) and run the script again. It moves the duplicate's evidence, agents and WCAG criteria over, also in
  `findings.json`, removes it and corrects the ledger. Name every other screen the problem appears on in `observed`.
- **Your own finds**, from the source or while you merge, go into `candidates.json` too, with `found_by` `["recon"]`: a
  verifier checks them like the others. So does each point in the `polish` of `notes.json` that breaks a WCAG criterion of
  level A or AA, with the agent that saw it in `found_by`.
- **Screen IDs.** Normalize them against `app-map.md`, using its list of dynamic segments. When you change a
  fingerprint, put the old one in `also`.
- **Malformed results**: ask the same agent once to put its `result.json` right (SendMessage). If that fails, and for
  missing results and "guard-failed" replies, send it once more, if the cap allows: print the prompt of the same ID with
  an `r1` suffix (`…-w1r1`, never a wave ID a later wave needs). That hands the unfinished units to the new agent, so
  leave the ledger alone; it needs its own copy of the auth file (`auth/<new id>.json`). Otherwise the unit becomes
  `deferred` with reason `malformed_result`.
- **"auth-failed" replies.** The saved login expired: ask the user to log in again (RECONNAISSANCE.md step 7) and send
  the agent once more the same way; with no one to log in, the unit becomes `deferred` with reason `no_login`. When that
  leaves a role with no login at all, take its jobs out of `jobs.json` too: every auditor needs a session for each role
  in it.
- **Jobs that ended `blocked`**, also after a finding, and whose cause is gone (the app answers again): send just those
  once more the same way (`lens-expert-anon-w1r1:J-b,J-c`). The others stay as they are.

Run the script again after your edits, then `validate.cjs --ledger`.

## Coverage critic

Only in `deep`, after wave 1, send one fresh `critic-<n>` agent (`build-prompts.cjs <output-dir> critic-1`). It replies with the
units it thinks are missing.

Run a second wave for accepted gaps if the agent cap allows, using `-w2` IDs with only the missing jobs
(`build-prompts.cjs <output-dir> lens-<lens>-<role>-w2:J-a,J-b`; a screen no job reaches needs a new job in `jobs.json`
first); otherwise mark them `deferred` with reason `wave_limit` or `agent_cap`. In `quick` and `standard` there is no
critic: after the wave, the parent marks every journey unit still `planned` as `deferred` with reason `wave_limit`. A
cap is never evidence of complete coverage, and the report lists every deferred unit.

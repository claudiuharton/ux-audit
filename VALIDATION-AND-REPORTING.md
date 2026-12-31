# Validation, Structured Output and Reporting

Contents: Phase 4, validate every candidate · The second look · Severity: three separate ratings · Phase 5,
`findings.json` · Phase 6, the reports

### Phase 4: Independently validate every candidate

Copy a saved session file for each planned verifier now, as `auth/verify-<n>.json` (and `auth/verify-<n>-<role>.json`
for each other login that a candidate of its needs or compares with), and check the files still work (RECONNAISSANCE.md,
step 7); the user logs in again only for expired ones.

**Grouping.**
- Make one verifier per **lens × role** that has candidates. It re-runs that lens's jobs and checks that
  lens's candidates. A candidate of several lenses goes to whichever of their groups has the fewest so far and a
  login that reaches its screen.
- An auditor candidate in the a11y domain goes to the a11y verifier (keyboard only) of a role that sees the screen,
  journey or not; one about touch or pinch zoom goes to the `mobile` one if there is one.
- Another auditor candidate tied to a journey step joins the verifier of that step's lens (of several, the one with the
  fewest so far); one with `journey: null`
  joins the verifier whose jobs pass its screen. If no job passes that screen, it goes to the a11y verifier, which opens
  the screen from the home page in Step 2.
- A `parity` group's verifier runs Step 1 with the parity prompt (two sessions, `guard-parity.js`) instead of a lens row;
  every other verifier runs `guard.js`. Give it every candidate with `only_on`: only it sees both addresses.
- Split a group of more than 10 candidates (the recount in FULL-AUDIT.md, "Planned agents", covers the extra verifiers),
  or give one or two too many to another verifier whose jobs pass their screens. The second verifier re-runs only the
  jobs its candidates come from (`pages` counts as one).
- Problems only a verifier hit (`new_candidates` in its result, which `merge-results.cjs` adds to `candidates.json`):
  first merge each one that another record already describes into that record (JOURNEYS.md, "Duplicates"). The rest form
  one last group (two, if over 10) for the spare verifier, as the lens and role most of them came from: copy it a
  session file now, and set aside records if its jobs use some up. It re-runs blind those of their jobs that this role
  has, and checks them all. What is left over, or comes up later, gets a second look (below).
- Stay within the planned verifiers. If they don't stretch, prioritize candidates from failed
  and abandoned jobs, then high confusion, and mark the rest incomplete.
- A verifier must not have found any of the candidates it checks. Prior confirmed findings on unchanged
  screens come here as regression checks.

**Blindness by timing and instruction.** Each verifier starts with only Step 1 and is told not to read
anything outside its own folder. Its candidates go into `<output-dir>/verify-inputs/<agent-id>.json`
**only after** it replies `BLIND-DONE`; `candidates.json` and other agents' logs are on disk, so
the instruction matters too.

Before you send step 2, give every record in `candidates.json` two fields: `verifier` (the ID that checks it) and
`severity` (your own rating by the anchors in SKILL.md, in case it is confirmed; the verifier never sees it). The two
steps, for a verifier that repeats a `mobile` lens agent's jobs (add `:J-a,J-b` to give it only some of them):

```bash
node <skill-dir>/build-prompts.cjs <output-dir> verify-3=lens-mobile-member-w1         # step 1: send the line it prints
node <skill-dir>/build-prompts.cjs <output-dir> check:verify-3                         # step 2: after BLIND-DONE
```

Send step 2's line to the same agent with SendMessage. If the harness can't continue an agent (no SendMessage), send a
NEW agent under the same agent ID, told to read the step 1 file as "already run: do not repeat the jobs" and then step
2's file: it reuses the still-open session by passing the same `-s=ux-<run-tag>-<agent-id>` (never the `attach` command)
and reads that verifier's `steps.jsonl` as its own blind run. If the session is gone, it opens a fresh one with SETUP
from its step 1 file (guard first).

Step 2's command writes the input file: the records of that verifier with their root cause, without the finders' fix or
any severity, and with each job's end state and whether it is core, so that the verifier can tell a job that failed from
one that only looked unfinished, and can apply the severity anchors.

The parent rejects any record whose `verified_by` is in its `found_by`. A missing or malformed `result.json` goes to
a new verifier if a planned one is left. Candidates still unverified at the end stay out of `findings.json`, and the run
becomes `incomplete`; only what the second look leaves open goes in as `needs_validation`.

#### The second look: no problem rests on one agent's word

Phase 4 ends when every problem has been checked by an agent that didn't find it. After the spare verifier, two kinds are
left: what it found itself, and what you noticed after giving out the candidates, such as two pages that disagree (put
that into `candidates.json` first, with `found_by` `["recon"]`). Give both to a verifier that has already run, found none
of them and has a login that reaches their screens; take a second one only if you must. Set `verifier` and `severity`, run
`check:verify-<n>` again and send that verifier the line. Its input now holds only what it has no record of yet, and its
blind run still counts, so this takes no new verifier and fits any cap. If the problem is already in `findings.json` as
open, the answer takes that record's place. Do it right away, while the data a problem needs is still in the app. If that
is gone, choose a verifier whose own pictures show the problem.

What turns up later, such as a polish point an editor calls a problem, gets the same. Then `severity-1` rates just those,
as after a doubt (below), and an editor checks their fixes. Two kinds stay open: what a second look itself turns up, and
what nobody else can check (the only verifier that sees both addresses found it, or a login has expired and nobody can
renew it). Write those into `findings.json` as `needs_validation` (record-examples.json shows the shape) with blocker
"seen by one agent only" and no `verified_by`, and say why in the report's `notes`. A re-check of earlier findings gives
no second looks: what is new there stays open (FULL-AUDIT.md, "Coverage and prior runs").

#### Severity: three separate ratings

People rating alone disagree too much for one rating to be used, and so do agents. Three rate every confirmed finding
by the same anchors, without seeing each other's rating:
1. **you**, the parent, for every candidate, in `candidates.json` before its verifier replies;
2. **the verifier**, in Step 2;
3. **`severity-1`**, one agent for the whole run, sent after `findings.json` is written (Phase 5) and before the reports.
   Use another model than yours if the Agent tool offers one, but not its smallest, and never a costlier one without asking
   (haiku, sonnet, opus, fable: from small and cheap to large and dear).

`node <skill-dir>/build-prompts.cjs <output-dir> severity-1` writes its input (the confirmed records without any severity)
and its instructions.

Then run `merge-results.cjs` again. It puts the three ratings in `severity_votes` and sets `severity` to the middle one,
lowered to a cap where one applies. When it prints a doubt of the rater's or two checkers who disagree (every run
repeats them), look at the evidence yourself. If only the words go too far, correct them in `findings.json`; two fixes
that work against each other are for the editors (Phase 6), who get every doubt too. If the facts are right but the
record's evidence doesn't show them, add a file that does. If the facts are in doubt, continue that finding's verifier
with the doubt, and once it has rewritten its `result.json`, not before, delete the record in `findings.json` and run
the script again. Then build `severity-1`'s prompt again, name the changed records to it, have it rate just those once
more (its `result.json` may hold only them), and run the script a last time.

### Phase 5: Write and validate `findings.json`

`node <skill-dir>/merge-results.cjs <output-dir>` writes every verifier's records to `findings.json`, shaped like
[record-examples.json](record-examples.json), and names the candidates no record came back for. What you change there
stays. Edit it for:
- **Fix**: the script takes the auditor's fix, location and `tried` (take that out if you change what it was tried on),
  since verifiers don't read the source, also when that auditor finished last; where no auditor of this run explained a
  problem, it takes the verifier's, and for an earlier finding prints where the fix was last time. Correct only what you
  know to be wrong: in Phase 6 editors check them all and look up the missing files. Its first sentence has to be clear
  by itself and free of code: the overview prints only that one, plus the next if it has under 50 characters. Open
  questions keep the fix too: often it is cheaper than the test.
- **Title and effect**: plain words for the app's owner, who has never seen this skill. Say what goes wrong for people
  ("People send invoices with the wrong due date and don't notice"), with no scores, labels or agent names.
- **Open questions**: when only a step agents never take (typing a password, paying) kept one open and the source shows
  the answer, say so in its `hypothesis` ("The code starts an empty cart at sign-in, so…"), and name it in the summary if it
  would be high or critical: a person can try it in a minute.
- **One change, one problem**: when one change would fix several confirmed findings, keep every record and set `part_of`
  on all but the most serious (of two alike, either) to that one's fingerprint, whose `fix` then has to settle them all.
  A `needs_validation` question gets `part_of` only when that fix settles it too. The report shows each group as one
  problem, so give the user the problem count of `REPORT.md`, not the validator's.

Journey units keep status `candidate`; the verdicts live in `findings.json`.

Then send `severity-1` (above) if anything is confirmed, run the script again and check the result:

```bash
node <skill-dir>/validate.cjs <output-dir>/findings.json --ledger <output-dir>/coverage-ledger.json --complete
```

With earlier runs, add `--prior <output-dir>/prior-findings.json` (FULL-AUDIT.md, "Coverage and prior runs").

Fix every error. An incomplete run validates without `--complete`.

### Phase 6: Build the reports

A script writes the three reports from the final records, so no finding, count, limit or test record gets lost. You write only
what takes judgment.

1. Set `run_status` in `run-metadata.json` to `complete` or `incomplete`.
2. Write `report.json` for an owner who wasn't there, in plain English. A fingerprint in it turns into the finding's number.
   `notes.json` holds what the agents noted beside the findings: polish points, what they left unresolved, and how it felt in
   their own words.

```json
{"summary": "3-5 sentences: can people do their jobs today, what stops them, what to fix first",
 "works": ["what goes well for its users, as seen in the logs, and no finding contradicts; [] if nothing stood out"],
 "session": {"who": "5 people who send invoices every month",
   "tasks": [{"task": "the job's situation, as you'd read it to them", "success": "what you'd see if it worked",
              "answers": ["<fingerprint of each finding or question it tells you about>"]}]},
 "polish": ["S-invoices: the date column wraps"],
 "notes": ["limits of this run only"],
 "differences": ["with a second URL: what differs between the two but does no harm, or is better; [] if nothing"]}
```

   - `session`: at most 6 tasks for one sitting, chosen to settle the open questions and the most severe problems.
     `null` only when there is nothing to ask, or after a re-check of earlier findings.
   - `polish`: from the agents' `polish` notes, each point once, no praise and nothing about the tools, and nothing that
     breaks a WCAG criterion of level A or AA: that is a problem and gets a second look (Phase 4). Those that start with
     "Different:" go into `differences`.
   - `summary`: what to fix first follows severity, or say why not (step 5 compares it with the table). No real users
     took part, so never write that something has already happened to them. With a second URL, say which version is
     worse where, which problems both have, what nobody compared (signing in, a job left out) and, if one is about to
     replace the other, what to fix before that and which problem of both can't wait. Never write that nothing else
     differs.
   - `notes`: what the user asked nobody to do, touch or report (`limits` in `run-metadata.json`), rubric files that
     were missing, screens in `app-map.md` nobody reached, a login that was missing (`no_login`), accounts that already
     held data (nobody then started from an empty one), test records the app can't delete and what removes them, jobs
     that only you chose, tested pages that aren't live yet, lists and search tried on little data only, an app that
     relies on service workers, an emulated locale, who said local uses only test services, the critic's result. Leave
     out personal data read from the app's screens, here and in `findings.json`: write what it is ("a customer's name"),
     not the name, email address or phone number itself. The reports also quote the agents' logs word for word: what
     must not show there goes into `"hide": ["Rossi"]` in `report.json`.
3. **Have every fix checked.** So far nobody has read one as the developer who has to make it. In three real audits half
   of them could not be built as written: they contradicted another fix or a written decision, broke something that uses
   the same code, or named no file. `node <skill-dir>/build-prompts.cjs <output-dir> editor-1 editor-2 …` gives each
   editor its 20 and `editor-1` your `report.json` too; `validate.cjs` prints how many it takes. Each also rates how much
   work every fix is (`fix.effort`: `S`, `M` or `L`). The report prints it, and lists as quick wins what is critical or
   high and `S`, and says which of them wait for the owner's answer. If you change a fix later, look at its effort too. Send them all at once,
   since they open no browser, then run `merge-results.cjs` and the validator again: what they changed goes into
   `findings.json`, each record once, so your own changes afterwards stay. Read their reasons (`why` in
   `agents/editor-<n>/result.json`) and take back what the evidence doesn't bear out. In `notes.json`, `texts` says what
   to correct in `report.json`, and which polish point is a problem that needs a second look (Phase 4); `patterns`, one
   mistake behind several problems, goes into the report by itself, unless `report.json` has a `patterns` list of its
   own. If the cap leaves no agent for one, follow its `prompt.md` yourself
   and put `"by": "parent"` into its `result.json`, so that the report counts no agent for it. With only one version's
   source, say so in `notes`.
4. Run `node <skill-dir>/build-report.cjs <output-dir>`. It writes `REPORT.md`, `FINDINGS-DETAIL.md` and
   `NEEDS-VALIDATION.md`, or says what is missing.
5. Read `REPORT.md` as its owner would. Correct what is wrong or unclear in `findings.json` or `report.json`, validate
   and build again. Never edit the three reports: the next build overwrites them. They are in English: to a user who
   writes another language, sum them up in it and offer a translated copy.

A clean run can have zero confirmed findings. The report then says so, with its limits.
